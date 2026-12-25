# Spec: Slash commands in the AI chat

Status: **waiting for approval**. Nothing here is built yet.

## Why

The message box has no commands. The user expects those of their agent, above all `/clear`.

## What the user gets

Typing `/` at the start of a message opens a list above the box. It filters while typing, arrows move, `Enter` or `Tab` picks, `Esc` closes. It has two groups.

**1. Chat commands**, done by BIRT Studio, the same with every agent:

| Command | What it does |
|---|---|
| `/clear` | empties the conversation; the next message starts fresh |
| `/agent` | chooses the agent |
| `/model` | chooses the model |
| `/effort` | chooses the effort level |
| `/mode` | Modifier, Aide or Développeur (when it is turned on) |
| `/aide` | lists the commands |

**2. Commands of the chosen agent:** the user's own commands and skills for that agent, with their description. Picking one puts `/name` in the box, so text can be added before sending.

## Rules

- A chat command sends nothing to the agent. `/model`, `/effort` and `/mode` offer the same choices as the selectors, which stay in step.
- `/clear` asks for no confirmation. It does not touch the report or its undo history.
- An agent command is sent with `/name` as the very first text, before the instructions BIRT Studio adds, or the agent does not recognise it.
- **Only what works is listed.** Each message is a separate one-shot run of the agent, so its terminal-only commands (`/login`, `/compact`, ...) are not offered. An agent with no custom commands shows the first group only.
- **Same permissions as any message.** In Rapport mode the agent may only use the BIRT Studio tools, so a command that needs files or the terminal says it could not.
- A text starting with `/` that matches nothing is sent as normal text.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Ready-made BIRT requests (`/corriger`, ...) | Same everywhere, but not what the user knows | Not chosen |
| The agent's own commands | What the user knows; the list differs per agent, and built-ins of the terminal must be redone by the app | **Chosen by the user** |
| Both, plus saved requests | More work | Later if missed |

## Technical outline

- Web: parsing and filtering as pure, tested functions in `web/src/lib/slash-commands.ts`. The list is part of the message box in `AiChatPanel.tsx`.
- Server: an endpoint returns the custom commands of one agent, read from its user and project folders, for the folder the agent runs in. `server/ai-plan.mjs` puts an agent command first in the prompt.
- Claude Code runs custom commands and skills in non-interactive mode when the prompt starts with `/name` (https://code.claude.com/docs/en/headless). For the other agents, the builder confirms this in current documentation and leaves out those that cannot.
- Text in `web/src/i18n.ts`, French and English.

## Done when

- [ ] `/` opens the list, usable with the keyboard only.
- [ ] After `/clear`, the chat is empty and the agent knows nothing of the earlier messages.
- [ ] A custom Claude Code command runs from the chat and its effect is visible in the answer.
- [ ] No listed command answers "unknown command".
- [ ] Tests cover the parsing, the filtering and the prompt order. The French guides are updated.

## Not included

Ready-made BIRT requests, saving your own requests from the app, plugin commands.

## How it is built

Evaluator-optimizer (https://agentpatterns.org/patterns/evaluator-optimizer/): one agent builds, a second checks against "Done when" and tries to break it without editing code, two rounds at most, then the user's test.

**Starts when** the Oleafly look of the AI panel is finished.
