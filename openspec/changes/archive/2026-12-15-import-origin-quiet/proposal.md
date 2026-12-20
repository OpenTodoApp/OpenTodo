## Why

Since 1.21.1 an imported task shows "Imported from <app>" in the task panel's top row, next to the project. An import's origin has no link and is rarely read, so at the top it is noise; and someone with thousands of imported tasks can only remove it one task at a time (#3018).

## What Changes

- An import's origin without a link leaves the panel's Where line and is one quiet line at the foot of the properties, after the notes. An origin with a link (GitHub, Linear, Gmail, a Trello card, a web page) keeps its part, since it opens its source.
- The bulk menu offers "Remove origin" for two or more ticked tasks when one has an origin: one batch, one Undo.

## Capabilities

### Modified Capabilities

- `web-app`: Task panel facets (where an unlinked import origin is shown).
- `bulk-actions`: a new requirement, Remove origin from several tasks.

## Impact

- `web/src/lib/taskOrigin.ts` (`originAtFoot`), `web/src/app/task-detail/Facets.tsx` and `TaskDetail.tsx`, `web/src/lib/undoActions.ts` (`originsRemovedUndoable`), `web/src/app/bulk/BulkActions.tsx`.
- No op, field or route change; no dependency.

Out of scope: removing origins through MCP or `ot`, the task page's facts column and a row's expanded details (both already list the origin last). Advances issue #3018 (no ROADMAP row).
