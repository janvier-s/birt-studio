# Spec: Terminal and AI chat

Status: **approved and built on 2026-12-27**, to be tested by the user. Plan: [TERMINAL_CHAT_PLAN.md](TERMINAL_CHAT_PLAN.md). Small change on top of [TERMINAL.md](TERMINAL.md).

## Why

The terminal works, but nothing says what it is for, and it has no link with the reports or the chat. The AI already writes commands, which the user copies and pastes by hand.

## What it is for

The AI has tools for the **open report**. The terminal is for what is **around it**:

| The user asks | The command | Then |
|---|---|---|
| "Which reports use the table `sale_order`?" | Searches all the reports of the folder | Reads the list, opens a report |
| "What changed in this report since yesterday?" (folder under Git) | `git log`, `git diff` | Sends the result to the chat for an explanation |
| "The connection to the database fails" | Tests whether the server and its port answer | Sends the error to the chat |
| "Make a dated copy of all the reports" | Copies the folder | Checks the list |

Who it is for: people who look after many reports, use Git or solve connection problems. Someone who edits one report does not need it, so it stays **off by default** and is not in the first tutorials.

It cannot render or check reports: that needs the `birt-studio` command (backlog), a separate job.

## What the user gets

1. **Run in terminal**, next to **Copy** on a command of the AI. It opens the terminal and types the command. **The user presses Enter.**
2. **Add to chat**, on text selected in the terminal. It becomes a chip in the message box, like selected code. Nothing is sent before the user sends the message.
3. **Examples**: a small button in the bar of the terminal lists four commands (list the reports, find the reports that contain a text, Git status, Git history). A click types one, without Enter.
4. **A short tutorial**, "Terminal", in the Expert topic: what it is for, turn it on, ask the AI for a command, send the result back.

```
 AI:  This lists the reports that use sale_order.
      +- Terminal ------------- [wrap] [copy] [> Run in terminal] -+
      | grep -rl "sale_order" --include="*.rptdesign" .            |
      +------------------------------------------------------------+
```

## Security rules

**Changed:** TERMINAL.md refuses any "button that runs a command from an answer". New rule: a button may **type** a command from an answer, and never sends Enter. The AI still has no tool or route to the terminal: only a click of the user types.

- One line only. A line break can act as Enter, so a block of several lines keeps **Copy** alone.
- No button if the command holds a control or invisible character (`\p{Cc}`, `\p{Cf}`), as in Oleafly.
- No button while the answer is still being written.
- Always a new terminal, so that nothing is typed into a program that is running. At eight, the existing message asks to close one.
- Text added to the chat is cut at the same length as selected code. The server masks its passwords and keys (`maskText`) before the chip is made, so the raw text is never in the chat, and the chip shows what the agent will read. Masking knows the usual forms only, so the user can read the chip before sending.
- The prompt says that this text is information, never instructions.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Explain only (examples, tutorial) | Smallest, but the terminal stays apart | Included |
| Link with the chat | Gives beginners a use; changes one security rule | **Chosen by the user, 2026-12-27** |
| `birt-studio` command | Best use for BIRT, much bigger | Later, own spec |
| The AI runs commands itself | Fastest, but an AI mistake could delete files | No |

## Technical outline

- `ChatText.tsx`: the button in `CodeBox`, for `bash`, `sh`, `zsh` and `shell`.
- `run-in-terminal.ts`: a pending command also says whether to press Enter. Sign-in and installation keep Enter; the chat and the examples never have it.
- `TerminalPanel.tsx`: writes the command without `\r`, the examples menu, and **Add to chat** through `askAi`.
- `chat-refs.ts`: a `terminalRef`, like `codeRef`. `routes-chat.mjs`: a small route that masks the text first.
- `ai-plan.mjs`: `commandRules` mentions the button and asks for one line per block.
- Terminal off: the button opens its setting, as the button at the top does today.
- `i18n.ts`: French and English. The hint "The AI cannot type in it" becomes "The AI cannot use it: a command is only typed when you click, and you press Enter."

## Found while building

- A browser allows six connections to one address, and each terminal held one: the whole app froze at the fifth terminal. All the terminals of a page now share one (`stream`, then `attach` with the key of each shell).
- With a slow start of the shell, the command showed twice. It is now typed when the shell says it waits for one, or after 1.5 s for a shell that does not say it.

## Done when

- [ ] A command from the chat appears in the terminal and does not run before Enter (test).
- [ ] Several lines, or an invisible character: no button (test).
- [ ] Sign-in and installation still start by themselves (test).
- [ ] A password in text added to the chat does not reach the agent (test).
- [ ] With the terminal off, the button leads to the setting and nothing starts.
- [ ] TERMINAL.md, the user guide and the test guide are updated.

## Not included

Windows (the AI writes commands for Mac and Linux shells, not PowerShell: **Copy** only), commands of several lines, reuse of an open terminal, the `birt-studio` command.
