# Spec: Annotations (point at anything and tell the AI)

Status: **built on every surface**: the PDF preview (2026-12-25), then the canvas and outline, properties, HTML preview and code (2026-12-27).

## Why

To ask the AI for a change, the user has to describe in words which element, line or property they mean. Pointing is faster and cannot be misread.

## What the user gets

1. An **Annoter** button. While it is on, hovering outlines what can be annotated, and a click opens a small note box. `Esc` leaves the mode.
2. Where one can annotate:

| Surface | Target |
|---|---|
| Canvas and outline | an element |
| Properties (ROM) | one property of an element |
| PDF preview | an element, or a dragged rectangle |
| HTML preview | an element |
| Code (XML, script, SQL) | a line or a selection |

3. A numbered pin on each annotated place, and the list of notes of the open report not yet sent. Each note can be edited, deleted, or clicked to jump to its target.
4. **Envoyer à l'IA**: the notes appear as chips above the message box of the built-in chat. A chip can be left out of the message, and its note then stays. The message can stay empty.

```
[Annoter]  hover > click > "en gras" > pin 1
AI chat:   [1 Label #42] [2 Invoice.rptdesign, line 120]  [message]  [Envoyer]
```

## Rules

- **One format for every surface:** number, report, target, note. The target always carries the element ID when there is one, using the same one-line link as "Copy link for AI".
  - Property: the property name and its current value.
  - Code: the file or script, line numbers and the selected text (cut at 20 lines).
  - PDF area: page, rectangle, and the elements under it.
- **Stored on the Mac, never in the report** and never in the repository. Notes are keyed by the report path and survive a restart.
- **A target that moves keeps its note:** elements are found by ID, code by its text.
- **A target that disappears keeps its note too**, marked "Cible introuvable" with its last label. Nothing is deleted without the user.
- **Sent notes stay:** once sent, a note is marked "Envoyée" and keeps its pin until the user marks it as done. If sending fails, it is not marked.
- **Screenshot:** only for the PDF preview, a crop around the target with its rectangle drawn. It goes to the agents that accept images. The others get the text alone, and the chip says so.
- Annotating never changes the report, and is not part of undo.

## The reverse: "Relire avec l'IA" (built, 2026-12-27)

The AI proofreads the rendered pages and leaves notes with `by: 'ai'`, in the same list and file.

- **Started by the user each time**, in a window that names the agent, the pages (6 at most) and what is sent.
- **No tool at all:** the turn runs in help mode with an empty tool list, so the bridge refuses every call. The answer is only text, read by `server/pdf-review.mjs` (`POST /api/chat/review`).
- **Pictures** go to the agents in `PICTURE_AGENTS` whose model reads them. The others get the text and its place, and the window says so.
- **Place:** the agent names lines of text (`3-12`) and the bridge computes the zone. An empty place is given in percent of the page. A remark without a valid place is dropped, and counted on screen.
- **A new review** replaces the AI notes of its pages that are still open. Rewriting one makes it the user's.
- Format and flow adapted from Oleafly `src/features/pdf-review`.

## Pins on the canvas (built, 2026-12-27)

A note of the PDF with an element also shows as a pin on that element in the canvas (`CanvasNotes.tsx`), with the same number. A click selects the element and shows the note. Notes on an empty place, on the page itself, or already done have no pin.

## Every surface (built, 2026-12-27)

- **One list for the report** (`ReportNotes.tsx`), opened from the canvas, the preview or the code editor. Each note has a badge with its surface, and a click goes to its target. Notes of the PDF keep their first format, without a `surface`; the others carry `surface: 'html' | 'canvas' | 'property' | 'code'`.
- **Code notes** are found again by their text, at the closest line that still has it. The list marks a note on the XML as "Cible introuvable" when its text is gone. For a script or a query it only does so when their element is gone.
- **Passwords** of data sources are never kept in a note: masked in the XML, left out for a property.
- **Several elements at once:** Cmd+click or Ctrl+click, and Shift+click in the outline. Formatting and deleting are one step to undo (`/api/elements/set-property-batch` and `/api/elements/delete-batch`).
- **Where is this used:** `where-used.ts` reads the XML of the report for a data set, column, parameter, variable or style.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Text context only (ID, property, lines) | Simplest, but "this gap is too big" in the PDF needs a picture | Not enough for the preview |
| Text context, plus a picture from the PDF preview only | The PDF page is already a canvas, so cropping is cheap | **Chosen** |
| Pictures of every surface | Needs a page capture library, for little gain where an ID already says everything | Later if missed |

## Technical outline

- Web: `web/src/lib/annotations.ts` holds the note type, the text sent to the AI and the re-finding of targets, as pure and tested functions. One store and one note box shared by all surfaces.
- Server: `GET` and `PUT /api/annotations?report=...`, one JSON file in the app's local data folder, never in the repository. The folder can be changed by an environment variable so tests do not touch the real one. The crop is saved there too.
- Sending: the notes are added to the prompt in `server/ai-plan.mjs`. Images: the builder confirms in current documentation how each command-line agent takes one (Claude Code, Codex, OpenCode first). The built-in agent may read only the note images, nothing more.
- Code target: from an XML line, the enclosing `id="..."` gives the element. This also serves "Code to view" in the roadmap.
- Interface parts may be adapted from Oleafly (`src/components/preview/PdfAnnotationComposer.tsx`, `PdfAnnotationsPanel.tsx`, `annotation-parts.tsx`, `src/features/pdf-annotations/context.ts`), with the credits required by [DESIGN_FORK.md](DESIGN_FORK.md).
- Text in `web/src/i18n.ts`, French and English.

## Done when

- [ ] A note can be put on each of the five surfaces of the table.
- [ ] Three notes from three surfaces are sent in one message, and the AI changes the right elements.
- [ ] A sent note is marked "Envoyée" and can be read in the chat message. A failed send does not mark it.
- [ ] Unsent notes are still there after a restart, and the report file is unchanged byte for byte.
- [ ] Deleting an annotated element leaves its note marked "Cible introuvable".
- [ ] A rectangle on the PDF reaches the AI as a picture with Claude Code.
- [ ] Tests cover the note text, the re-finding of targets and the storage. The French guides are updated.

## Not included

Notes on BIRT Studio's own interface ("Développeur"): planned as a second spec, using the same note format. Pictures of the canvas and the HTML preview. Sharing notes between machines.

## How it is built

Evaluator-optimizer (https://agentpatterns.org/patterns/evaluator-optimizer/): one agent builds, a second checks against "Done when" and tries to break it without editing code, two rounds at most. In two passes, each tested by the user:

1. Notes, canvas, outline, properties, preview elements, and sending.
2. Code editors, PDF rectangle and picture.

**Starts when** the Oleafly look is finished, because both touch the same files. It builds on the "Send to AI" button.
