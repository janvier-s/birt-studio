# Web search in the chat (the globe), 2026-12-25

Built as planned in `2026-12-25-doc-search.md`, for Claude Code and Codex only. Nothing is committed. No real AI message was sent.

**To know first: Codex is still hidden in the app** (`server/ai-locks.mjs`: "not proven with your account yet"). Its globe is built and its command is tested, but nobody sees it until Codex is unlocked. Today the globe works with Claude Code.

## The two open points

**1. A redirection to a site outside the list.** Tried with the real Claude Code 2.1.358, a fake AI and a false internet on this Mac.
- A site outside the list is refused, and nothing is sent to it.
- An allowed page that redirects outside is stopped: the outside address was never asked for.
- One surprise: Claude Code has its own list of well-known sites, and opened `docs.python.org` although it is not on ours. A small guard (`server/ai-web-guard.mjs`) now runs before each page and refuses it. With the guard, only our list opens.

So WebFetch is kept for the short list.

**2. The words searched.** Both agents give them, so both the words and the sources are shown. Codex was tried in version 0.180.0 with a fake server.

## What it does

- The globe is under the message box, in Chat and in Aide. It is off by default and on for one message. Other agents and Developer mode do not have it.
- When the AI needs the web, it says so and the globe lights up. A click sends the same question again. If something else is being written, the click only turns the web on.
- The first time in a conversation, BIRT Studio asks if the BIRT gives access to real data. It asks again when another BIRT is opened, or when its connection or the default values of its parameters change.

| Answer | What the AI gets while it searches | Sites |
| --- | --- | --- |
| Oui, Je ne sais pas | The question only | Short list |
| Autre... | The question and the user's rule | Short list |
| Pas de vraies données, mais prévu pour | Layout, columns, queries. No preview, rows, connection or earlier messages | Short list |
| Non | Everything | Any |

- Short list: Axelor, BIRT (Eclipse), GitHub, Stack Overflow.
- After "Oui", the AI goes back to the BIRT by itself with the web off, if it needs to.
- After a search, each change in that conversation asks first, at every level, also after a restart. "Allow all" is not possible. Developer mode is refused there.
- Another conversation cannot read a tab that used the web. An answer passed on with "Continuer dans..." brings the same caution with it.

## What the server refuses

The page is not trusted. The server refuses the web without an answer, with a wrong answer, for another agent, in Developer mode, and when the page does not say what comes with the message. What an answer forbids never reaches the prompt, the tools, the pictures, the history or the other tabs. Any attached picture counts as data.

The tests found one real leak, now fixed: after a restart, "Non" let earlier messages through although the server no longer knew which BIRT they were about.

## Limits

- The words searched leave the computer before the user sees them: they are shown, not approved.
- With "Oui", the question itself goes out. If the user types a customer name in it, that name goes out too.
- With "Pas de vraies données", names or values written in the texts and queries of the BIRT are visible to the AI. The pop-up warns about it.
- The rule of "Autre..." is only given to the AI. The app says that it cannot guarantee it.
- Codex always reads saved copies of pages, never live sites, also with "Non".
- If a company forbids hooks in Claude Code, the guard does not run. The well-known sites of Claude Code would then open too.
- With "Non", earlier messages are left out when they were about another BIRT or connection, or came before a restart.

## Checks

- New file `45-web-search.test.mjs`: 28 tests, all pass. They include the attacks above.
- Without the globe, the commands of the 7 agents are exactly those of before.
- Full suite: 555 tests, 547 pass. The 8 failures are the 8 known ones. After it, only the place of two buttons changed.
- Look checked in dark French and light English, on a copy of the app with a stand-in for Claude Code.

## Small edits elsewhere

`server/index.mjs`, `web/src/api.ts`, `web/src/types.ts` and `web/src/i18n.ts` (the `webSearch` block, and one more line, `web`, in `aiAsk`, for the title of the question before a change).

## Étapes pour le guide de test

À faire avec Claude Code et un BIRT d'exemple. Ces étapes envoient de vrais messages.

1. Ouvrez un BIRT, puis l'IA. Un globe est sous la zone de texte. Choisissez un autre agent que Claude Code ou Codex : le globe disparaît.
2. Revenez à Claude Code et cliquez sur le globe. La question « Ce BIRT donne-t-il accès à de vraies données sensibles ou personnelles ? » s'affiche.
3. Cliquez sur « Qu'est-ce qu'une donnée sensible ou personnelle ? ». Une fenêtre explique, avec deux liens vers la CNIL. Fermez-la.
4. Choisissez « Oui » et validez. Le globe est allumé et une ligne dit que l'IA ne voit que votre question.
5. Demandez : « Cherche sur le web comment éviter un saut de page avant le premier groupe, puis fais-le ici. » Les mots cherchés et les pages ouvertes s'affichent sous la réponse. Le globe s'éteint.
6. L'IA continue seule avec le BIRT. Elle demande avant chaque changement, même avec le niveau qui ne demande rien. Refusez : rien ne change.
7. Cliquez sur le globe : la question ne revient pas. Le lien « Changer » permet de changer la réponse.
8. Ouvrez un autre BIRT et cliquez sur le globe : la question revient.
9. Dans une nouvelle conversation, globe éteint, demandez une information récente, absente de la documentation. Si l'IA demande le web, le globe s'éclaire. Un clic repose la même question.
