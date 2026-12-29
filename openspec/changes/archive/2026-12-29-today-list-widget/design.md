# Design

## Context

The iPhone widget extension already has everything a list needs: `TodayProvider` (the publication, the rows ticked here and their 30 minutes), `TodayDay` (rows and count with ticked rows left out), `TaskRows` (the app's compact row with the completion circle, `CompleteTaskIntent`) and the Inbox and Project widgets' layout (a header with the count, the rows, an empty or locked line).

## Decisions

### D1. A second widget, not a change to the Today widget

The ring was chosen for the Today widget (widget-ring-dial); replacing it would undo that choice for everyone. A separate widget kind, `TodayListWidget`, in the small, medium and large families, lets a person pick the list, the ring, or both. It uses `TodayProvider` as it is, so ticked rows hide, come back after 30 minutes and reload exactly as on the Today widget, and `WidgetPublication.reload()` reloads its kind too.

### D2. What fits

The header ("Today" and the open count in the accent) and, under it, up to 5 lines in the small and medium sizes and 13 in the large. When more tasks are open than lines, the last line says "+N more" (N from the published count less the rows shown, so tasks beyond those published count too). The small size's rows drop the muted details (`TaskRows.details = false`): at its width they would cut the title to a few letters; the accessible name still says everything. No "Updated" footer: Reminders-like lists spend that line on a task.

## Risks / Trade-offs

- The iOS code does not compile in a cloud session; the build and tests run in CI where a macOS runner is assigned, and a look on a real iPhone after the merge is a task.
- Data model: none. No op, field or route.
