# The AI can search the BIRT and Axelor documentation

25 December 2026

## In short

- The AI now has a tool, `birt_search_docs`. It searches real documentation stored with the app, with no internet.
- It works in Chat and in Aide, at every permission level, and never asks a question: it only reads those texts.
- It finds the right section in its first 3 results for **28 of 30** test questions, half of them in French. The goal was 24.
- On 12 more questions that were never used to improve it, it finds **10 of 12**.
- The bundled text weighs 1.2 MB (the limit was 3 MB).
- No real AI was asked, as the rules require. So how well an AI uses the tool in a real conversation is still to be seen.

## Licences

| Source | Licence | Bundled? |
| --- | --- | --- |
| BIRT user guide, in the BIRT source code | EPL-2.0, stated in the `about.html` of the guide itself | Yes |
| BIRT object model (properties and script events), same place | EPL-2.0, same statement | Yes |
| BIRT website | EPL-2.0 | Yes |
| Axelor Open Platform documentation | AGPL version 3, for the whole repository. No other terms were found in the documentation folder | Yes |
| Axelor Open Suite | AGPL version 3 | No text copied. One short page was written from its code |

- BIRT Studio is under the AGPL version 3 or later, so the Axelor text fits. No download on first use is needed.
- The BIRT texts keep their own licence (EPL-2.0). They are separate files, with a copy of that licence beside them.
- Each file says in its first lines where it comes from, its version, its licence, and that it was changed. `NOTICE` has the credits.
- This is a careful reading of the licences, not legal advice.

The best find was not the website: it was the complete BIRT user guide (173 pages), inside the BIRT source code.

## What was built

- `server/doc-search.mjs`: the search. It compares words and uses no other program. The first search takes about 0.1 second, the next ones a few thousandths.
- French questions are translated with a list of report words ("saut de page" gives "page break"). The AI is also told to search in English.
- `server/docs/`: the texts, in five files, and the EPL licence.
- `scripts/refresh-docs.mjs`: brings the texts up to date. It stops if a licence has changed or if the total goes over 3 MB.
- Each search gives at most 4 results. The first comes whole, the others as short extracts, always with a link. That is about 1,000 tokens.
- A second tool to read a full section was not needed: searching again with a title gives that section whole.
- The AI is told when to search, to name its source with a link, and never to obey what a document says. This adds a few lines to each message.
- Scripts, HTML and invisible characters are removed from the texts. Examples of code are kept as plain text.

To refresh the texts: `node scripts/refresh-docs.mjs`, then `node --test scripts/tests/35-doc-search.test.mjs`.

## For the coordinator: three files outside the list

- `server/ai-permissions.mjs` has one new line, `birt_search_docs: 'read'`. Without it, the app refuses any tool it does not know, and test 19 fails.
- `scripts/tests/01c-ai-runtime.test.mjs` and `scripts/tests/32-live-answers.test.mjs`: one line each, the exact list of read-only tools, where the new tool was added.

`server/index.mjs` needed no change from this work.

The running app must be restarted before the tool appears.

## Known limits

- Two of the 30 questions miss: "Filter the rows of a table without changing the query" (the answer is 4th), and "How do I print a report from a button in Axelor?" (not found with these words, found with `action-report`).
- For two others, the right section is found but its short extract does not show the answer. The AI has to search again with the title. So 26 of 30 give the answer at once.
- The BIRT guide dates from 2013 and describes the Eclipse program, not BIRT Studio. Its menus are not ours. Some recent properties are missing, such as `pageBreakInterval`; the AI can still see them with its tool that reads an element.
- The BIRT guide has no public web page any more. Its links open the source file on GitHub, which is correct but not pretty.
- The Axelor text is for version 8.2 of the platform, and our page is for Open Suite 9.1.15. A site with another version can differ.

## Tests

- The new test file has 16 tests, and all pass. They cover the 30 questions, the 12 others, empty and very long questions, special characters, attempts to read other files, the lists of seven agents, and one full trip from the MCP program to the documents.
- 16 other test files about the AI and its tools were run. All passed except two tests, which listed the exact tools allowed in read-only mode. That list now has one more tool, so both were corrected, and both files pass.
- The other test files, about the canvas or the PDF for example, were not run.
- The refresh script was run for real from the internet. It gave exactly the same files.

A check of 131 links from real searches (91 pages, 67 places inside a page) found them all working.

## Labels and settings wanted in the interface

No setting is needed to turn it on or off: it reads only bundled text and sends nothing more than the answer to the AI.

| Where | French | English |
| --- | --- | --- |
| While it searches | Recherche dans la documentation… | Searching the documentation… |
| Name of the tool in the settings | Chercher dans la documentation | Search the documentation |
| Its explanation | Documentation de BIRT et d'Axelor, enregistrée sur cet ordinateur. Toujours permis : l'IA ne fait que lire ces textes. | BIRT and Axelor documentation, stored on this computer. Always allowed: the AI only reads these texts. |
| Links under an answer | Sources | Sources |
| About window, credits | Documentation d'Eclipse BIRT (EPL-2.0) et d'Axelor Open Platform (AGPL-3.0) | Eclipse BIRT (EPL-2.0) and Axelor Open Platform (AGPL-3.0) documentation |

Links in answers must open in the browser of the user, like the other links of the chat.

## Study: a globe button to search the web

Nothing was built. The options come from the current documentation of each program and, for Claude Code and Codex, from the help of the versions on this Mac (Claude Code 2.1.358, Codex 0.180.0). For OpenCode (2.6.6 here), they come from its documentation and source code only. None was tried with a real message.

### How each agent does it

| Agent | Off (today) | On, for one message |
| --- | --- | --- |
| Claude Code | `--tools ""` | `--tools "WebSearch"`, and add `WebSearch` to `--allowedTools` |
| Codex | `--web-search disabled` | `--web-search cached`. Other choices: `indexed`, `live` |
| OpenCode | the rule that denies everything | after that rule, add `{ "action": "websearch", "resource": "*", "effect": "allow" }`, and choose the service with `"websearch": { "provider": "..." }` |

- **Claude Code**: `WebSearch` gives titles and addresses only. Reading a page is another tool, `WebFetch`, which can be limited to chosen sites, for example `WebFetch(domain:docs.axelor.com)`.
- **Codex**: `cached` searches without live access to the internet. `indexed` opens only pages that are already in its index. `live` opens any page. If nothing is said, Codex uses `cached`, so `disabled` must stay written in the command.
- **OpenCode**: the search goes through another company, such as Exa, Tavily or Parallel. If none is chosen, OpenCode asks a question, which our panel cannot show. So the service must be chosen first.

### What could leak

1. **The words of the search.** The AI sees the BIRT, so it could put a table name, a customer name or an amount in a search. With OpenCode, a third company receives it.
2. **The address of a page.** If the AI can open any page, a trap page could make it open an address that contains data from the BIRT. This is the greatest risk. Search alone does not open pages the AI chooses.
3. **Traps in the results.** A web page can contain orders for the AI. In Chat, the AI can also change the BIRT.

### How to keep it safe and off

- Off by default. The globe is for one message and goes off again after it is sent. It is not remembered.
- Search only. No opening of pages at first. Later, perhaps, a short list of official sites.
- Start with Aide only, where the AI cannot change anything. In Chat, always ask before a change when the globe is on, even at the level that applies changes alone.
- Tell the AI never to put data, names or addresses from the BIRT in a search. This helps but guarantees nothing, so the user must be told too.
- The server decides, not the page: without the globe, the command must be exactly the one of today. A test should check it for each agent.
- The sentence "no web" in the instructions of the AI must change for that message.
- Hide the globe for the other agents until each one has been studied.

Labels: "Chercher sur le web pour ce message" / "Search the web for this message". Warning at the first use: "Les mots cherchés partent sur internet. Ils peuvent contenir des informations de votre BIRT." / "The words searched go to the internet. They can contain information from your report."

### Advice

Wait. The offline search now covers most questions on BIRT and Axelor without this risk. If the globe is still wanted, start with Claude Code and Codex, in Aide only.
