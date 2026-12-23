# BIRT Studio (`51.05-birt-studio`)

Local-first 4-panel IDE for Eclipse BIRT (`.rptdesign`, `.rpttemplate`, `.rptlibrary`) without Eclipse:

1. **Code** — Monaco XML editor (auto-syncs to selected element `id="..."`), JS event scripts (`onCreate`, `onRender`, `beforeFactory`), and Dataset SQL editor.
2. **Visual Builder + Full `rom.def` Inspector** — Interactive layout canvas (Master Pages, Grids, Tables, Rows, Cells, Labels, Text, Data, Images), Outline tree, Palette quick-insert, and a metadata-driven Property Inspector reading **every Eclipse property, enum choice, unit, inherited/local state, and structure list** directly from BIRT 4.26’s `rom.def` via `IDesignEngine`.
3. **Live Preview** — Warm `IReportEngine` PDF (~300ms) & HTML (~130ms) rendering with report parameter controls.
4. **AI Chat** — Runs your local **Claude Code** or **Codex** subscription CLI wired directly to BIRT Studio’s live **MCP server** (`server/mcp-stdio.mjs`), so edits go through `IDesignEngine` with real `Ctrl+Z` undo and live UI refresh across all 4 panels.

## Quick Start

```bash
chmod +x scripts/*.sh
./scripts/dev.sh
# Open http://localhost:4172
```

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
