# Spec: Terminal

Status: **waiting for approval**. Nothing here is built yet.

## Why

The user wants to run commands (git, build, agent sign-in) without leaving BIRT Studio.

## What the user gets

- A **Terminal** button that opens a drawer at the bottom, resizable, closed with the same button.
- A real shell (the user's own, `$SHELL`), starting in the folder of the open report, with colours, interactive programs, copy and paste.
- Closing the drawer keeps the shell running. **Redémarrer** starts a new one. Reloading the page reconnects to it.

## Security rules

A shell reachable from a web page can do anything the user can. All of these are required.

- **Off by default.** It is turned on in the settings, with one sentence saying what it allows.
- The server listens on `127.0.0.1` only, as today.
- Every terminal request and the WebSocket connection check: the `Origin` is exactly BIRT Studio's own address (a missing `Origin` is refused), the `Host` is `127.0.0.1` or `localhost` with the right port (blocks DNS rebinding), and a random token.
- The token is new at each server start, never in an address, a log or a file, and never readable by another origin (no `Access-Control-Allow-Origin` on the route that gives it).
- When the setting is off, the routes do not exist.
- The AI cannot type in the terminal: no MCP tool and no button that runs a command from an answer.

**Before the terminal:** today only `/api/chat` checks the origin, and the other routes answer any website. This must be closed first, otherwise another site could turn the setting on.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Open the Mac's Terminal in the report folder | A few lines and no new risk, but outside the app | Offered to the user as the small option |
| Run one command and show its output | No interactive programs, so sign-in and editors fail | No |
| Real shell in the page (xterm.js, node-pty, WebSocket) | What the user asked for; native module and the rules above | **Proposed** |

## Technical outline

- Web: `TerminalDrawer.tsx` with xterm.js, loaded only when first opened.
- Server: `server/terminal.mjs` with `node-pty` (https://github.com/microsoft/node-pty) and a WebSocket. These are the server's first installed packages: the builder checks that `node-pty` builds with the Node in use, and that the app still starts without it (terminal shown as unavailable).
- Input, output and size changes only go through the WebSocket. One shell at a time. It ends when the server stops.
- Credits and licences of the new packages go in `NOTICE`.

## Done when

- [ ] An interactive program (an editor, an agent sign-in) works, and follows the drawer size.
- [ ] A wrong or missing origin, host or token is refused, each proven by a test.
- [ ] With the setting off, no terminal route answers.
- [ ] Stopping the server leaves no shell process behind.
- [ ] The French guides are updated.

## Not included

Several tabs or splits, "Add to chat", running a command from an AI answer, Windows.

## How it is built

Evaluator-optimizer (https://agentpatterns.org/patterns/evaluator-optimizer/): one builder, then a reviewer whose job is to attack the security rules without editing code. Two rounds at most, then the user's test.

**Starts when** the settings window exists.
