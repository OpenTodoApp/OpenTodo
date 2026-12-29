## Context

The docked panel's body is a size container (`task-panel`); `[data-panel-columns]` holds the relations, the facts and the main column in that order, so one column already shows the facts first. The panel is 26 to 44 rem wide by default (`--panel-w`) and up to 64 rem with its handle.

## Decisions

D1. **Facts first up to 48 rem.** The owner chose variant B of three (A: always one column; C: facts above in two columns of lines). At 48 rem the panel is about 770 px, wider than the default panel on any screen, so two columns appear only when someone widens the panel for it.

D2. **A proportional column.** From 48 rem the grid is `minmax(0, 3fr) minmax(16rem, 2fr)`: about 300 px at 48 rem and 400 px at 64 rem, enough for "Today 18:15–19:00 · deadline Thu 31 Dec, 4 days" on one line.

D3. **A hairline under the facts** when they stand above, the same soft border that parts the column, so the facts read as one block before the subtasks and the notes.

## Risks / Trade-offs

A long note now starts lower in the default panel; the facts block is five or six lines. That is the layout people had before 1.29 and asked for back.
