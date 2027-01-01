# Proposal

## Why

The Habits screen lists each part of the day by Remind me time, then title, so a person cannot keep their habits in the order they do them ([#3324](https://github.com/OpenTodoApp/OpenTodo/issues/3324), from discussion #3318). The maintainer chose an own order within a part of the day, and no stacks (Factory OT-1484 on OT-1369).

## What Changes

- **An own order within a part of the day.** A habit moves one place up or down within its part of the day: Move up and Move down in its menu (the week board, the narrow rows and the phone's hold sheet), Alt+Up and Alt+Down on its focused row, and a mouse drag of a board row. Each move shows "Order changed" with Undo.
- **Personal and synced.** The order is the person's, stored on their settings row as the ordered list of habits placed by hand, and never changes a habit's project, position, part of the day or time. Habits never placed keep today's order (time, then title) after the placed ones.
- **Followed everywhere habits are listed in parts of the day:** the Habits screen (board, rows, phone), the Habits sidebar and Today's habit pills.

Not **BREAKING**: one additive op field (`user_prefs.habits_manual_order`), no migration, no environment variable, no dependency.

Out of scope: stacks or named groups of habits, moving a habit into another part of the day by dragging, the native screens (they show habits only as one summary row), the CLI, the API and MCP tools, which keep their order.

Roadmap: none (an enhancement from an issue; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: a new requirement "Own order within a part of the day".

## Impact

- `internal/sync/ops.go` (one `user_prefs` field), the generated op schema, the schema fixture and the v1 surface snapshot.
- Web: `web/src/lib/habitOrder.ts` (new), the Habits model, board, rows, phone screen, Today's pills; locales.
- Docs: `docs/habits.md`, `docs/habits-phone.md`; a changelog fragment.
