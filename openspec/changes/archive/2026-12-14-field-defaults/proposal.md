## Why

A custom field had no default value (GitHub issue #2626): a choice field "Status" with Quote, Ordered and Done could not start new tasks at Quote. pixari chose (2026-12-14) to apply defaults to new tasks only, never to existing ones.

## What Changes

- A field definition gets an optional default value (new additive content field `default_value`), set in the Fields dialog.
- A task created on a device starts with the defaults of the fields that apply to its project, in its creation operation.
- Existing tasks are never written; the detail panel still shows an empty value as empty.
- The REST API and the assistant tools create tasks without defaults (the server cannot read an encrypted default).

## Capabilities

### Modified Capabilities

- `custom-fields`: default values for new tasks.

## Impact

- `internal/sync/ops.go`, `internal/e2ee/contentfields.go` (one content field), generated schema, OpenAPI and v1 surface.
- `web/src/lib/fields.ts` (`fieldDefault`, `setFieldDefault`, `defaultValues`, renamed option keeps the default), `web/src/lib/ops.ts` (`planTask`), the Fields dialog and the panel's field editor.
