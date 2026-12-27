## Why

A choice field holds one option (GitHub issue #3502). A supervisor tracking work for several people wants a field "For" holding Anna and Luca together, and the board's columns kept free for the status (To do, In progress, Blocked) instead of one column per person. pixari approved the feature on 2026-12-26 in the triage round.

## What Changes

- A new field type `choices` ("Multiple choice"): options like a choice field, and a value of one or more of them.
- A value is stored as the chosen options one per line, in the options' order: the same shape as the definition's options, a plain string on the wire, so the op log, the server's value check, encryption and every reader that passes a string on keep working.
- The task panel's editor is the label picker's multiple combobox; rows, cards and columns show the options joined by commas; a filter `for = Anna` matches a task holding Anna among others.
- Renaming an option rewrites it inside every value holding it; a default may hold several options.
- The REST API, the assistant tools and the desk's public form accept the type (a form offers one option of it).

Out of scope: archiving an option instead of deleting it (the issue's second ask), changing an existing choice field into a multiple one (types never change), grouping a board by a field. Not on ROADMAP.md (enhancement of custom fields). Not **BREAKING**: a new type string is additive, and an older client shows the value read-only as text.

## Capabilities

### Modified Capabilities

- `custom-fields`: the `choices` type.

## Impact

- `internal/sync/fields.go` (type list, value check), `internal/httpapi/fields.go` and `forms.go`, `internal/agenttools` (options listed, tool description), `internal/sync/ops.go` comment and generated schema.
- `web/src/lib/fields.ts`, `types.ts`, the Fields dialog, the panel's `FieldsGroup`, the filter evaluator, the form preview and public form page, the catalogs.
- Docs: `docs/custom-fields.md`, `docs/api.md`, `docs/sync.md`, `docs/filters.md`.

## Design notes

- Data model: no new entity field. `field.type` gains the value `choices`; `fields.<id>` holds a string as before. Two devices changing the same task's value offline resolve by last-writer-wins on the whole value, like every field value.
- Screen: no new pattern. The panel reuses the multiple `ComboboxPanel` of the label picker (docs/design-patterns.md, pickers), so no workbench proposal; the panel row stays one row, within the interface budget, and no shortcut is added.
- No dependency, no effect on image size or memory.
