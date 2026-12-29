# Proposal

## Why

A grocery list sorted into aisles has many sections, and most of them are empty at any moment. Their headers take space and push the items you need down the list ([discussion #2832](https://github.com/OpenTodoApp/OpenTodo/discussions/2832), [#3789](https://github.com/OpenTodoApp/OpenTodo/issues/3789); Factory OT-1395 → OT-1486). Today an empty section you made stays, and you can only fold or archive it by hand.

## What Changes

- **Empty sections in Display options.** A project's List grouped by Section, a reusable list's too, offers **Empty sections**: Show (the default) or Hide. The choice is personal and synced like Completed tasks.
- **Hidden, not lost.** With Hide, a section with nothing listed in it is left out, and one line after the last section says how many are hidden, with Show (and then Hide) on this device.
- **Back when needed.** A hidden section comes back as soon as a task is in it; a section added during the visit stays; while a task is dragged in the web app every hidden section shows, so it can be dropped there. The Section picker, quick add, the board and every other page are unchanged.

Not **BREAKING**: one additive op field, `project_prefs.empty_sections`; no migration, route, setting, environment variable or dependency. Older clients ignore the field and show every section.

Out of scope: the Inbox's own sections, a label page's project groups, saved views, the board, the timeline, and the native lists' drag (they show the hidden sections with the line's Show).

Roadmap: none (a small evolution of sections from a user ask; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `list-display-options`: a new requirement "Hide empty sections".

## Impact

- `internal/sync/ops.go` (new `project_prefs` field), the generated op schema.
- Web: `lib/listDisplay.ts`, `lib/listGroups.ts`, the list model, the grouped list, the Display options panel, the native list view model.
- Guides: reusable-list-aisles ("Hide empty aisles"), linked from sections-and-boards. Text in every shipped language.
