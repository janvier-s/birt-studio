# Spec: Expression Builder (Milestone 2B, part 1)

Status: **waiting for approval**. Nothing here is built yet.

## Why

Counted in the 87 Axelor reports: 9,749 expressions.

- 8,264 (85 %) only read one column: `dataSetRow["name"]` or `row["name"]`.
- 88 span several lines, 79 are longer than 120 characters.

So the most common case must take one click, and the rare long script needs a real editor.

## What the user gets

1. An **fx** button next to every expression field:
   - ROM Inspector: `expression` properties and expression fields inside lists (visibility, highlights, maps, filters, sorts, parameter bindings).
   - Data & Groups workbench: aggregation expression and filter, group key, sort key, filter.
   - Text elements: the `<value-of>` parts of dynamic text.
2. A dialog with three areas:
   - **Left, what can be inserted**, with a search box: columns available at this place, report parameters, variables, functions. A click inserts at the cursor. A double-click on a column replaces the whole expression and applies it.
   - **Center, the editor** (Monaco, JavaScript) with autocomplete.
   - **Bottom:** syntax error with its line, or the value computed on the first preview row when data is available.
3. **Apply** (`Cmd+Enter`), **Cancel** (`Esc`). One apply is one undo step.

## Rules

- **Right column prefix:** `row["x"]` for bindings of the enclosing table or grid, `dataSetRow["x"]` when defining a binding. The list only offers what BIRT accepts at that place.
- **Functions offered:** `Total`, `BirtMath`, `BirtDateTime`, `BirtStr`, `BirtComp`, `Formatter`, `reportContext`, and the Axelor helpers `I18n` and `ImageTool`, marked "Axelor only" because the preview may not have them.
- **Constant or JavaScript:** BIRT stores both. The type of an existing expression is never changed silently. 230 Axelor expressions are constants.
- **Syntax errors warn but do not block:** Apply stays possible, because some reports rely on unusual code.
- **Nothing is executed** while typing. The preview value uses the existing data preview and its DDL guard.

## Technical outline

- Daemon: `GET /api/element/{id}/expression-context?property=...` returns columns (with type and origin), parameters, variables and the right prefix. `POST /api/expression/check` parses only, with the Rhino parser shipped with BIRT.
- Web: `ExpressionField` (input + fx button) replaces the plain inputs, `ExpressionDialog` holds the editor, and pure insertion helpers live in `web/src/lib/expression.ts`.
- MCP: `birt_check_expression` and `birt_get_expression_context`, so AI agents get the same help.

## Fixed at the same time

- The script editor's autocomplete fails: the JavaScript language worker is not bundled (`toUrl` errors in the console).
- Unsaved script or SQL text is lost when another script or element is selected: keep it, or ask.

## Done when

- [x] In `Invoice.rptdesign`, every expression field opens the builder with the right columns.
- [x] Replacing one column by another takes two clicks after opening the dialog.
- [x] A missing parenthesis is reported with its line.
- [x] One `Cmd+Z` reverts one Apply, and saving keeps the constant or JavaScript type.
- [x] Opening then cancelling leaves the file identical, byte for byte.
- [x] Tests cover the context endpoint, the parser and the insertion helpers. The French guides are updated.

## Not included

Visibility rules form (part 2), styles inspector (part 3), step-by-step debugging.

## How it is built

Evaluator-optimizer pattern (https://agentpatterns.org/patterns/evaluator-optimizer/): one agent builds from this spec, a second one checks the result against "Done when" and tries to break it without editing code. Two rounds at most, then a final check and the user's own test.
