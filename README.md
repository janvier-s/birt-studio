# BIRT Studio (`51.05-birt-studio`)

Local-first 4-panel IDE for Eclipse BIRT (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) without Eclipse:

1. **Code** : Offline bundled Monaco XML editor (auto-syncs to selected element `id="..."`), JS event scripts (`onCreate`, `onRender`, `beforeFactory`), and Dataset SQL editor with automatic flush on `Cmd+S`.
2. **Visual Builder + Data Explorer + Full `rom.def` Inspector** : Prominent searchable, universally renameable **Body Outline** (`F2` / double-click, supporting `Label`, `Row`, `Cell`, `Column`, `Group`, etc.), **Data Explorer** tab (`Outline | Data`) with JDBC/Flat File/XML/Scripted creation, `beforeOpen`/`DDL` safety badges, **Live + Offline Mock Data Preview** (with DDL Safety Guard), **Drag-to-Bind** columns onto Tables, **Table Data & Groups Workbench** (`Bindings`, `SUM`/`COUNT`/`AVG`/`MIN`/`MAX`/`RUNNINGSUM`, `Groups`, `Sort`, `Filters`), interactive layout canvas, Palette quick-insert, and a metadata-driven Property Inspector reading **every Eclipse property, enum choice, unit, inherited/local state, and editable structure list** directly from BIRT 4.26's `rom.def` via `IDesignEngine`.
3. **Live Preview** : Warm `IReportEngine` PDF (~336 ms) & HTML (~136 ms) rendering with report parameter controls, auto-render toggle, and one-click download.
4. **AI Chat** : Runs any of 8 local subscription CLIs (**Claude Code**, **OpenAI Codex**, **Antigravity**, **Mistral Vibe**, **GitHub Copilot**, **OpenCode**, **Kilo Code**, **Freebuff**) with 3 modes (**Edit** the report through the live MCP server `server/mcp-stdio.mjs`, **Help** read-only Q&A, and **Developer**, off by default, to modify BIRT Studio itself). An agent is offered only once it is proven to stay away from your files and terminal (today: Claude Code, Copilot, Mistral Vibe, Antigravity, OpenCode), and BIRT Studio asks before each change, save, deletion or writing query (see [the permissions](docs/specs/PERMISSIONS.md)), with SSE live sync, atomic `birt_batch_rename`, and real `Cmd+Z` undo across all panels.

Also includes **FR / EN i18n**, **Light / Dark mode**, resizable panels (defaulting to **Code + Visual + ROM**), **Save As**, dirty-state protection, and **Recent files**.

- **Guide utilisateur (FR, pour les habitués d'Eclipse BIRT) :** [docs/USER_GUIDE.md](docs/USER_GUIDE.md) (comparatif Eclipse, fonctions clés, Explorateur de Données, raccourcis clavier et exemples de prompts IA).
- **Guide de test & recette QA (FR) :** [docs/TEST_GUIDE.md](docs/TEST_GUIDE.md) (parcours de validation pas à pas Phases 0, 1 et 2A, Atelier `Données & Groupes`, `Invoice.rptdesign` Axelor et Chat IA).
- **Full product plan:** [docs/ROADMAP.md](docs/ROADMAP.md) (Phase 0, Phase 1 & Milestone 2A complete; Milestones 2B, 2C and Phases 3–4 planned).
- **Direction & Axelor docs:** [docs/EXECUTIVE_OVERVIEW.md](docs/EXECUTIVE_OVERVIEW.md) (présentation direction FR), [docs/OLEAFLY_AXELOR_SPEC.md](docs/OLEAFLY_AXELOR_SPEC.md) (Axelor & Oleafly UX spec), and [docs/ON_SITE_HANDOFF.md](docs/ON_SITE_HANDOFF.md) (on-site deployment checklist).

## Quick Start

```bash
chmod +x scripts/*.sh
./scripts/dev.sh
# Your browser opens on http://localhost:4172
```

Or run the production bundle directly on port `4171`:

```bash
./scripts/start.sh
# Your browser opens on http://127.0.0.1:4171
```

Only a browser opened through this link can use the app. For another one: `node server/open-link.mjs --print` gives a link, valid once for 5 minutes (development: add `4171 http://localhost:4172`).

Optional environment variable: `BIRT_WORKSPACE_DIR=/path/to/reports` to configure the default workspace folder.

Limits against a hostile report or request, each changed by its own variable: `BIRT_SCRIPT_SECONDS` (60, the processor time of all the scripts of one render), `BIRT_MAX_BODY_BYTES` (50 MiB) and `BIRT_MAX_RENDER_BYTES` (100 MiB, the file made from a report).

## Automated Tests

Run the end-to-end TDD test suite (spins up isolated daemon + bridge test instances):

```bash
./scripts/test.sh
```

The runner starts at most two test files at once. Use `BIRT_TEST_CONCURRENCY=1 ./scripts/test.sh` for a lighter run, or pass specific test files to the script.

## External MCP Usage

You can also connect any external MCP client (Claude Code, Codex, Cursor, Orca) directly to the open studio:

```json
{
  "mcpServers": {
    "birt-studio": {
      "command": "node",
      "args": ["/Users/Janvier/Work/50-59-tools/51-apps/51.05-birt-studio/server/mcp-stdio.mjs"]
    }
  }
}
```

These agents can only read the report, until you change **Agents hors de ce panneau (MCP)** in the **...** menu of the AI chat. Their questions then appear in BIRT Studio.

## License

AGPL-3.0-or-later, see [LICENSE](LICENSE) and [NOTICE](NOTICE).
