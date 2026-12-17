# Proposal

## Why

Issue #2622: a project collects sections that are finished ("Done", "Sprint 12", "Last year") but still hold tasks worth keeping. Deleting a section loses its grouping; keeping it clutters the list and the board. Projects can be archived; sections cannot. The maintainer decided on a simple rule: archiving a section takes it and its tasks out of the project's list and board, and changes nothing else about the tasks.

## What Changes

- **Archive section** in a project section's menu (heading, column and command palette); an archived section's menu has **Unarchive**. Both are one step with Undo. Inbox sections do not offer it.
- An archived section and its tasks leave the project's List (under every grouping) and Board, for a folded **Archived sections** group at the end of the List, per device folded by default. Opened, each archived section follows as its own section with its tasks.
- The tasks are not changed: they stay in Today, Upcoming, search, reminders, feeds and every other list exactly as before.
- One additive op field, `section.archived_at` (nullable number). No new route, setting, dependency or shortcut. Not **BREAKING**.

The REST API carries `archived_at` like the section's other fields (read and `PATCH`). Out of scope: hiding archived sections from section pickers, the assistant tools, the public list page and the display screen; these show an archived section like any other.

Roadmap: no ROADMAP.md item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sections-and-boards`: adds "Archive a section".

## Impact

- Server: `internal/sync/ops.go` (`section.archived_at`), the generated op schema.
- Web: `web/src/lib/listGroups.ts` (the archived group, board columns), `web/src/lib/undoActions.ts` (`archiveSectionUndoable`), `web/src/app/Sections.tsx`, `web/src/app/palette/registry.ts`; five new messages.
- Tests: `web/src/app/archiveSections.test.tsx`.
- Docs: `docs/sections-and-boards.md`, `docs/sync.md`, `docs/api.md` (with the regenerated OpenAPI description and v1 surface), `changelog.d/Added/archive-sections.md`.
- Size: a few hundred bytes.
