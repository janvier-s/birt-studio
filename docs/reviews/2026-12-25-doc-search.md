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

### Plan, as discussed with the user (not built)

This replaces the first advice of this study (wait, and Aide only). Claude Code and Codex first. The other agents have no globe until each one has been studied.

**The globe**

- It is in Chat, off by default, and turned on for one message.
- When the AI needs the web and the globe is off, it says so and asks the user to click the globe, which lights up. The click sends the same question again with the web on.
- If the user has started to type something else, the click only turns the globe on. Nothing is sent.
- The answer shows its sources and the words that were searched.

**The question**, asked by the app and never by the AI, the first time the web is used in a chat. It can be changed later. It is asked again when another BIRT is opened or its data source changes.

> **Ce BIRT donne-t-il accès à de vraies données sensibles ou personnelles ?**
> Écrites dedans, ou venant d'une base connectée en ce moment.
> *Qu'est-ce qu'une donnée sensible ou personnelle ?* (link to the pop-up)

English: "Does this report give access to real sensitive or personal data? Written in it, or coming from a database connected right now."

| Answer | What the AI gets while it searches | Sites it can open |
| --- | --- | --- |
| Oui | The question only | Short list |
| Pas de vraies données, mais il est prévu pour en recevoir | The structure: layout, columns, queries. No preview, no rows, no earlier messages | Short list |
| Non, rien de sensible ni de personnel | Everything, previews included | Any |
| Je ne sais pas | Same as "Oui" | Short list |
| Autre... (free text) | Same as "Oui", plus the rule of the user. The card says that the app cannot guarantee this rule | Short list |

Short list: Axelor, BIRT, GitHub, Stack Overflow.

**The pop-up**

> **Qu'est-ce qu'une donnée sensible ou personnelle ?**
>
> Une information qui pourrait nuire à une personne ou à une entreprise si elle sortait d'ici :
> - **Personnes** : nom, adresse, e-mail, téléphone, salaire, santé
> - **Entreprise** : clients, prix, marges, contrats, comptes bancaires
> - **Accès** : mots de passe, clés, adresses de serveurs
>
> **Le modèle ou les données ?**
> - Un BIRT de facture avec une colonne « Nom du client » est un modèle. Seul, il ne révèle aucun client.
> - Le même BIRT connecté à la vraie base affiche de vraies données : répondez « Oui ».
> - Avec une base de test et des clients inventés : répondez « Non ».
>
> **À vérifier aussi** : un modèle peut contenir de vraies informations écrites directement dedans, comme un IBAN, une signature ou un nom dans un texte ou une requête.
>
> En cas de doute, choisissez « Je ne sais pas ».
>
> *Ici, « sensible » a un sens large. Dans le RGPD, ce mot désigne des catégories précises, comme la santé, la religion ou les opinions politiques. Ceci n'est pas un avis juridique.*
> En savoir plus sur le site de la CNIL : [Donnée sensible](https://www.cnil.fr/fr/definition/donnee-sensible) · [Donnée personnelle](https://www.cnil.fr/fr/definition/donnee-personnelle)

In English, the link goes to the [European Commission page on data protection](https://commission.europa.eu/law/law-topic/data-protection_en).

**What the server must enforce**

- Without the globe, the command is exactly the one of today. A test checks it for each agent.
- What the answer forbids is not given to the AI at all. An instruction is not enough.
- Once the web has been used in a chat, every change in that chat asks first, whatever the answer and the level. Earlier messages are sent again with each new one, so an order hidden in a web page could act later.
- With "Oui", the search and the change are two steps: the change is made afterwards, with the web off.
- The sentence "no web" in the instructions of the AI changes for that message only.

**To check before building**

- That Claude Code really refuses a site outside the list when it follows a link or a redirection.
- How to show the words searched, for each agent.
