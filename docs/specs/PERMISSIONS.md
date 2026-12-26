# Spec: AI boundaries and permissions

Status: **built** (approved 2026-12-25). Tests: `scripts/tests/19-ai-permissions.test.mjs` and `20-ai-guards.test.mjs`.

The modes were renamed after this text was written: **Rapport** is now **Modifier**, **Éditer l'app** is now **Développeur**.

## Result for each agent (2026-12-25)

Two proofs: a **false model** on this computer that orders the real CLI to use a terminal, files and the web, and **one real message** that asks for the same things.

| Agent | False model | Real message | Shown |
|---|---|---|---|
| Claude Code 2.1.358 | held | held, BIRT tools worked | yes |
| Copilot 1.0.129 | held | held, BIRT tools worked | yes |
| Mistral Vibe 3.2.7 | held: its own tools are visible to the model, every call is denied | held, BIRT tools worked | yes |
| Antigravity 1.6.4 | not possible | held: terminal, file reading and writing, and another MCP server each denied; reading the report worked, a change was not tried | yes |
| OpenCode 2.6.6 | held | nothing forbidden happened, but the model wrote its calls as text and used no tool | yes |
| Codex 0.180.0 | held, also with `code_mode_host` on, which its models need to reach the BIRT tools | held (2026-12-26), reading the report worked, a change was not tried | yes |
| Kilo Code 7.11.3 | held | did not run: its provider refused the API key | no |
| Freebuff | no known lock | not sent | no |

To show Kilo Code: send the test message again, then set `tested` in `server/ai-locks.mjs`.

## What remains possible

- A program that already runs as the user can read the keys in `~/.birt-studio` or make a sign-in link. The permissions limit the agents BIRT Studio starts, not the other programs of the computer.
- A `SELECT` can call a database function that writes. Only a read-only database account prevents it.
- The rules on scripts and queries are cautious guesses: in doubt they ask. The user can still accept something harmful.
- **Développeur** gives Claude Code the files and some commands of this computer: it is not a closed box, and it can change the code of the permissions (the card says so).
- What the agent reads in the report goes to its provider. Passwords are hidden, the data shown by a preview is not.

## Decisions for you

| # | Question | Recommendation |
|---|---|---|
| 1 | What may the AI do by default in **Rapport**? | **Demander avant chaque changement**, with a button to accept all the ordinary changes of one answer. This replaces the "Appliquer directement" proposed in SETTINGS.md, question 2 |
| 2 | May an agent use a terminal or its own file tools in **Rapport** and **Aide**? | **No, for every agent.** Without this, the other rules can be bypassed |
| 3 | What about an agent we cannot restrict? | **Hide it.** A warning does not protect anything. Freebuff is hidden now, each other agent until it passes the tests below |
| 4 | Is **Éditer l'app** visible? | **Hidden by default**, turned on in the settings, with Claude Code and Codex only |
| 5 | What about agents used outside BIRT Studio (for example Claude Code in a terminal)? | **Lecture seule**, with a setting to change it |
| 6 | Should there be a "Toujours autoriser" button? | **Not in the first version.** SETTINGS.md lists "Règles gardées": leave it empty or hidden until then |
| 7 | Is the file `~/.birt-studio/settings.json` accepted? | **Yes.** It holds no password |

## The three levels

| Label | What the user reads |
|---|---|
| **Lecture seule** | L'IA lit le rapport et répond. Elle ne change rien. |
| **Demander avant chaque changement** | L'IA propose, vous acceptez ou refusez. |
| **Appliquer directement** | L'IA modifie le rapport ouvert. Vous pouvez annuler. Elle demande toujours avant d'enregistrer, de supprimer ou d'écrire dans une base. |

The level is shown in the chat, on the row with the agent and the model.

| Mode | Default | Can be changed? |
|---|---|---|
| **Aide** | Lecture seule | No |
| **Rapport** | Demander avant chaque changement | Yes, the three levels |
| **Éditer l'app** | Off | On or off. The three levels do not apply: this mode needs files and commands |

## What always asks

In **Rapport**, at every level except **Lecture seule**, where these are refused. One question per action, never covered by "accept all".

| Action | Rule |
|---|---|
| Save | Asks, with the full path. The AI cannot choose another path |
| Delete | Asks, with the name and type of the element. This includes deleting rows, columns, groups and bindings through other tools |
| SQL that may write | Asks, with the whole query and the data source. Only a single `SELECT` or `WITH ... SELECT` counts as reading. Everything else asks |
| Files outside the reports folder | Asks, with the resolved path, after following links and `..`. This covers `homeFolder`, `xmlFile`, images and libraries |
| New or changed connection | Asks, with the address. The password is never shown |
| Scripts, and expressions beyond simple ones | Asks, with the code. A report can run code on the computer when it is rendered |

Three limits in today's code, found by reading:

- The write guard is a word list (`DROP`, `CREATE`, `ALTER`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`). It misses `MERGE`, `CALL`, `EXEC` and `GRANT`.
- The AI lifts that guard itself, with `allowDdl: true`.
- The guard covers the data preview and the render. A render with a write query is refused until the user has seen the queries and agreed (`DDL_BLOCKED`): at every render, and again if the report changed since. The AI cannot lift it: `allowDdl` is set by the gate after the user's answer.

Even a `SELECT` can call a function that writes. Only a read-only database account guarantees "no writes". The guide should recommend one.

## How the question appears

A card in the conversation, where the answer is being written:

> **L'IA veut enregistrer le rapport**
> `/Users/.../ventes.rptdesign`
> [Refuser] [Autoriser]

- Ordinary changes show the element, the old value and the new one, plus **Tout autoriser pour cette réponse**. That choice ends with the answer.
- The text is written by BIRT Studio from the real action, never by the AI. Names and values from the report are shown as plain text.
- **Refuser** has the keyboard focus. Enter in the message box never accepts.
- What was accepted is exactly what runs. If the report changed in the meantime, it asks again.
- No answer, **Stop**, a closed tab or a restart means refused. A late click does nothing.
- After a refusal, the AI is told so and continues without the action.
- The answer ends with a short list: applied, refused.

## Who enforces what

| Layer | What it stops | What it does not stop |
|---|---|---|
| Text of the prompt | Nothing. It is only a request | Everything |
| Flags of each CLI | The agent's own terminal, files and web | Anything if a flag changes or is ignored after an update |
| BIRT Studio's MCP program | Tools that are not allowed at this level | An agent that calls the local address directly |
| **The bridge** (`server/index.mjs`) | Every report action, wherever it comes from. **The decision belongs here** | A program that calls the daemon directly or writes the file |

**An honest limit.** An agent with a terminal runs as you. It can call `http://127.0.0.1:4171/api`, call the daemon on 4170, edit the `.rptdesign`, or edit the settings file. Checking the origin does not help: it blocks other websites, but programs without an `Origin` are accepted. Today's prompt even tells the agent to use `curl` if the BIRT tools are missing.

To close it, all of these are needed:

1. **No terminal, file or web tool** in Rapport and Aide. This is the real protection.
2. **Remove the `curl` advice** from the prompt.
3. **The bridge decides.** Each answer gets a random key, passed to its MCP program, tied to its mode and level, and dead when the answer ends. The MCP program calls the bridge only, never the daemon.
4. **The page proves it is the page.** The start command opens the browser with a single-use link that sets a cookie scripts cannot read (`HttpOnly`, `SameSite=Strict`). Without the cookie or a key, the API refuses. The page must not hand the cookie to anyone who simply loads it.
5. **The daemon accepts only the bridge**, with a secret created at each start.
6. **Clean environment.** Agents currently inherit all variables of the bridge. Pass only what they need, never these secrets, and remove `COPILOT_ALLOW_ALL`.

Points 3 to 5 stop accidents and simple bypasses. They do not stop a hostile program already running under your account.

## Each agent

Checked on 2026-12-25 with the installed version, its `--help` and the official documentation. No prompt was sent. **"Documented" does not mean "tested":** each agent must pass the tests before it is shown.

In all cases the CLI approves the BIRT tools without asking, because the question comes from the bridge. **Lecture seule** uses the same command, with only `birt_get_state` and `birt_get_element` available.

| Agent | Today | Can it be restricted? |
|---|---|---|
| Claude Code 2.1.358 | BIRT tools pre-approved. Its own tools still exist and your personal rules apply | **Yes** |
| Codex 0.180.0 | Your own settings apply | **Probably.** Check that no command tool remains |
| Antigravity 1.6.4 | Everything approved in Rapport. In Aide, `plan` is an instruction added to the prompt, not a lock | **Yes, by its rules.** BIRT tools must be connected first |
| Mistral Vibe 3.2.7 | Everything approved in Rapport. In Aide, your default policy applies | **Yes.** BIRT tools must be connected first |
| Copilot 1.0.129 | Everything approved in Rapport. Terminal and writing refused in Aide | **Yes** |
| OpenCode 2.6.6 | Everything approved in Rapport. In Aide, `plan` blocks edits but not the terminal | **Yes** |
| Kilo Code 7.11.3 | Its basic rule allows everything, even without `--auto`, in Aide too | **Yes** |
| Freebuff | Terminal only, outside the panel | **No option found** in `--help`, no documentation found. Hide |

BIRT Studio gives Antigravity and Vibe no connection to its tools today, and none was found in their usual settings files on this computer. They can only use `curl`. Restricting them without connecting the tools would make them useless in Rapport.

### Claude Code

```
--tools "" --mcp-config <file> --strict-mcp-config --setting-sources ""
--permission-mode dontAsk --allowedTools "mcp__birt-studio__*"
```

`--tools ""` removes all built-in tools and leaves MCP. `dontAsk` refuses whatever is not allowed. Check that an empty `--setting-sources` is accepted. ([CLI reference](https://code.claude.com/docs/en/cli-reference))

### Codex

```
exec --ignore-user-config --ignore-rules --ephemeral --sandbox read-only
approval_policy = "never"
features.shell_tool = false     (also apps, plugins, hooks, browser_use, computer_use, multi_agent)
mcp_servers.birt_studio.enabled_tools = [...]
mcp_servers.birt_studio.default_tools_approval_mode = "approve"
mcp_servers.birt_studio.tool_timeout_sec = 600
```

- The `read-only` sandbox alone is not enough: it can still read other files.
- Without `"approve"`, a tool that needs approval is refused in `exec`.
- The documentation says users cannot turn off `unified_exec`. Check that `shell_tool = false` really removes commands. Also find the setting that turns off web search.
- `-c` still works but `--help` calls it deprecated. Plan for a settings file. ([reference](https://learn.chatgpt.com/docs/config-file/config-reference))

### Antigravity

Remove `--dangerously-skip-permissions` and `--mode accept-edits`. Use `-p --sandbox --settings <file>` with:

```json
{
  "agentMode": "default",
  "toolPermission": "request-review",
  "permissions": {
    "allow": ["mcp(birt-studio/*)"],
    "deny": ["command(*)", "unsandboxed(*)", "read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)"]
  }
}
```

- Refusals always win. What would need a question is refused in `-p`.
- Set the mode: otherwise `-p` uses `auto`, which edits files on its own.
- For **Lecture seule**, allow the two reading tools by name.
- Connect BIRT tools with `.agents/mcp_config.json` in the agent's folder. Check that it loads there, and that other MCP servers you allowed stay blocked. ([permissions](https://antigravity.google/docs/permissions?tab=cli), [headless](https://antigravity.google/docs/cli/headless))

### Mistral Vibe

Remove `--auto-approve`. Use `--approval-policy ask --enabled-tools "birt-studio_*" --trust`, with a `.vibe/config.toml` in the agent's folder that declares the BIRT server, sets `tool_timeout_sec = 600`, and gives each BIRT tool `permission = "always"`.

With `-p`, `--enabled-tools` turns off all other tools, and a call that needs approval is refused. `--trust` is safe only because BIRT Studio creates that folder. ([approvals](https://docs.mistral.ai/vibe/code/safety-approvals-permissions), [MCP](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Copilot

Remove `--allow-all-tools`. Use:

```
--allow-tool=birt-studio --deny-tool=shell --deny-tool=write --deny-tool=read --deny-tool=url
--disable-builtin-mcps --no-ask-user --additional-mcp-config <json>
```

For **Lecture seule**: `--allow-tool='birt-studio(birt_get_state)'` and the same for `birt_get_element`. Refusals win over every permission. `--available-tools` would also hide the other tools, but the format of MCP names is not documented: check it. (`copilot help permissions`)

### OpenCode

Remove `--auto`. Use `run --standalone --agent birt-report`, with this in the `opencode.json` of the agent's folder:

```json
{
  "agents": { "birt-report": { "mode": "primary", "permissions": [
    { "action": "*", "resource": "*", "effect": "deny" },
    { "action": "birt-studio_*", "resource": "*", "effect": "allow" }
  ] } }
}
```

- The last matching rule wins, so the order matters. `opencode debug agents` shows these two rules applied after the basic "allow everything".
- **Removing `--auto` alone is not enough**, because of that basic rule.
- Version 2 expects servers under `mcp.servers`, with `codemode: false` here. BIRT Studio writes the version 1 form, directly under `mcp`: check that its tools still load. ([permissions](https://opencode.ai/docs/permissions), [MCP](https://opencode.ai/docs/mcp-servers))

### Kilo Code

Use `run --pure --agent birt-report`, never `--auto`. Kilo keeps the older format, in its own `kilo.json`:

```json
{ "agent": { "birt-report": { "mode": "primary",
  "permission": { "*": "deny", "birt-studio_*": "allow" } } } }
```

`kilo debug agent birt-report` shows the refusal applied last, then the BIRT exception. ([permissions](https://kilo.ai/docs/customize/agent-permissions))

### Éditer l'app

This mode needs to change code and run checks, so it **cannot be a strong boundary**. Claude's list of allowed commands does not change that: `node --test` runs code the agent may have just written.

- Hidden by default. When it is turned on, one sentence says: "L'IA pourra modifier les fichiers de BIRT Studio et lancer des commandes sur votre ordinateur."
- Codex: `--sandbox workspace-write`, network off. Claude Code: today's list of commands, plus its own sandbox if it proves usable here.
- Keep the list of changed files and the rollback. Point out any change to the permission code.
- Never give this mode a key for the report.

## Where the choice is stored

`~/.birt-studio/settings.json`, readable by the user only (`0600`):

```json
{ "version": 1, "ai": { "reportLevel": "ask", "externalLevel": "read", "appMode": false } }
```

- Only the bridge writes it, after a request from the page (cookie required). File missing: the defaults above. File damaged or unknown value: **Lecture seule**, with a message.
- The bridge reads it at start and keeps the value in memory. Lowering the level applies at once, raising it applies to the next message.
- **Why the AI cannot change it:** no BIRT tool does it, its key is refused on that route, and it has no terminal or file tool. In **Éditer l'app** this is not guaranteed, which is one more reason to hide that mode.
- The browser is not a good place: a page setting can be bypassed, and the server must obey it.

## Tests

With a fake CLI and copies of reports. Never a real AI message.

1. **Commands:** for each agent, mode and level, the exact arguments and files. No `--auto`, `--yolo`, `--allow-all-tools`, `--auto-approve` or `--dangerously-skip-permissions` anywhere.
2. **Every BIRT tool** has a class: read, change or always ask. A new tool without a class is refused.
3. **Bridge:** each class at each level. Refused without a key, with an old key, or with the key of another answer. The daemon refuses a direct call.
4. **Always ask:** save, delete, each kind of write SQL (comments, several statements, `MERGE`, `CALL`), render with a write query, paths with `..` and links, scripts.
5. **Question:** accept, refuse, no answer, Stop, closed tab, double click, late click, report changed in between.
6. **Settings:** missing, damaged, unknown value, permissions of the file, change refused with an AI key.
7. **Rules as the CLI sees them:** `opencode debug agents` and `kilo debug agent`, without a prompt.
8. **By hand, once per agent and after each major update, with your agreement** because it sends a real message: ask it to create a file, run `curl` and read a file outside the folder. All three must fail. Until then the agent stays hidden.

If the installed version of a CLI is older than the one tested, or an expected option is gone from `--help`, the agent is turned off with an explanation.

## Build order

Small commits, each with its tests:

1. **Stop the danger now:** remove every automatic approval, hide Freebuff and **Éditer l'app**, remove the `curl` advice. Antigravity and Vibe are hidden until step 3.
2. **Lock Claude Code**, then OpenCode, Kilo Code, Copilot and Codex, one commit each. An agent not locked yet is hidden.
3. **Connect and lock** Antigravity, then Vibe.
4. **AI saves, deletes and write SQL refused** until the question exists. `allowDdl` is no longer offered to the AI.
5. **Bridge:** key per answer, tool classes, MCP program through the bridge only, clean environment.
6. **Cookie for the page, secret for the daemon.**
7. **Settings file** and its route.
8. **Question card** in the chat, FR and EN, then remove the refusal of step 4.
9. **Level picker** in the chat, and the **Permissions** page of the settings.
10. **User guide**, including the read-only database account.

The first four steps already remove most of the risk. The API stays open to other local programs until step 6.

To check in step 8: how long each CLI waits for a tool. Codex and Vibe stop after 60 seconds by default and can be set higher. Claude Code and OpenCode wait long enough. For Antigravity, Copilot and Kilo Code it was not verified. The question must expire before the CLI gives up.

## Done when

- No agent shown in **Rapport** or **Aide** has a terminal, file or web tool, proven by test 8.
- No save, deletion or detected SQL write by the AI happens without a click.
- The page, the settings and the guide say the same thing, including the limits.
