# BIRT Studio (`51.05-birt-studio`)

Local-first 4-panel IDE for Eclipse BIRT (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) without Eclipse:

1. **Code** : Offline bundled Monaco XML editor (auto-syncs to selected element `id="..."`), JS event scripts (`onCreate`, `onRender`, `beforeFactory`), and Dataset SQL editor with automatic flush on `Cmd+S`.
2. **Visual Builder + Full `rom.def` Inspector** : Prominent searchable, universally renameable **Body Outline** (`F2` / double-click, supporting `Label`, `Row`, `Cell`, `Column`, `Group`, etc.), collapsible **Report Resources** drawer, interactive layout canvas, Palette quick-insert (`+Label`, `+Text`, `+Data`, `+Grid`, `+Table`, `+Image`, `+Row`), and a metadata-driven Property Inspector reading **every Eclipse property, enum choice, unit, inherited/local state, and editable structure list** directly from BIRT 4.26’s `rom.def` via `IDesignEngine`.
3. **Live Preview** : Warm `IReportEngine` PDF (~336 ms) & HTML (~136 ms) rendering with report parameter controls, auto-render toggle, and one-click download.
4. **AI Chat** : Runs any of 8 local subscription CLIs (**Claude Code**, **OpenAI Codex**, **Antigravity (`agy`)**, **Mistral Vibe**, **GitHub Copilot**, **OpenCode**, **Kilo Code**, **Freebuff**) wired directly to BIRT Studio’s live **MCP server** (`server/mcp-stdio.mjs`), with SSE live sync, atomic `birt_batch_rename`, and real `Cmd+Z` undo across all panels.

Also includes **FR / EN i18n**, **Light / Dark mode**, resizable panels (defaulting to **Code + Visual + ROM**), **Save As**, dirty-state protection, and **Recent files**.

- **Guide utilisateur (FR, pour les habitués d'Eclipse BIRT) :** [docs/USER_GUIDE.md](docs/USER_GUIDE.md) (comparatif Eclipse, 10 fonctions clés, raccourcis clavier et exemples de prompts IA).
- **Full product plan:** See [docs/ROADMAP.md](docs/ROADMAP.md) (Phase 0 & Phase 1 complete; Phases 2–4 planned).

## Quick Start

```bash
chmod +x scripts/*.sh
./scripts/dev.sh
# Open http://localhost:4172
```

Or run the production bundle directly on port `4171`:

```bash
./scripts/start.sh
# Open http://127.0.0.1:4171
```

Optional environment variable: `BIRT_WORKSPACE_DIR=/path/to/reports` to configure the default workspace folder.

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
