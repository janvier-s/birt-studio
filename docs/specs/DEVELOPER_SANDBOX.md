# Developer mode: what limits the AI

Checked on 2026-12-27, macOS, Claude Code 2.1.358.

## Today

- Developer mode is off by default, and absent from the packaged app.
- The agent starts in the folder of BIRT Studio (`APP_ROOT`, or `BIRT_APP_ROOT`). The chat shows this folder.
- The folder is where the agent starts, not a wall. Claude Code runs with `acceptEdits` and a short list of commands (`server/ai-plan.mjs`), Codex with its own `workspace-write` sandbox. A command they are allowed to run has the rights of the user.
- Each turn is compared with a snapshot taken before it. The card lists the source files, and counts what a build or an install made apart (`server/app-changes.mjs`). "Undo" puts back both. Files that Git ignores, such as `web/dist/`, are not in the snapshot: a new build makes them again. `server/node_modules/` is the exception, because the server runs it.
- Files outside the folder are not in the snapshot: the card cannot show them, nor undo them.

## `sandbox-exec` on macOS

Tried by hand with a profile that allows everything except writing outside the folder, `/private/tmp`, `/private/var/folders` and `/dev`:

| Check | Result |
| --- | --- |
| `claude --version` starts | Yes |
| Writing in the home folder | Refused, as wanted |
| A sandbox inside this sandbox | Refused by macOS (`sandbox_apply: Operation not permitted`) |

It is feasible for Claude Code, but it is not switched on:

- Claude Code writes its sign-in, its settings and its sessions in the home folder (`~/.claude`, `~/.claude.json`, or `CLAUDE_CONFIG_DIR`), and can refresh its sign-in in the Keychain. A profile must let these through. A full turn with a sign-in to refresh has not been tried.
- Codex starts its own sandbox for each command, which fails inside another one. It must stay out of it.
- `sandbox-exec` is marked as deprecated by Apple, and does not exist on Windows or Linux.
- Reading and the network would stay open: it limits damage, not leaks.

Next step, if wanted: an option for Claude Code only, off by default, tested with a real turn, a sign-in refresh, `pnpm build` (which writes in the pnpm store) and `scripts/build-daemon.sh`.
