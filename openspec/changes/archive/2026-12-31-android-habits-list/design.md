# Design

## Context

The Habit widget already handles the account, check-in date, receipts and cycle end. The launcher may detach while a check or a day change is being published.

## Goals / Non-Goals

One list should agree with the single widgets while offline. Android must never decide when a habit is due or write a task.

## Decisions

1. Reuse the Today layout, its ring drawing, menu and theme. A second header would drift when Today changes. The ring counts the checked rows in the current publication. Check controls reuse Habit’s icons, amounts and labels. Keep the published order so a check stays in place for undo.
2. On Android 12 and later, send the header and collection together so a launcher that missed a data-change event can reattach safely. Older versions use one protected adapter per widget. Both read one representation of the visible rows.
3. The plus targets the Habits page with the same new-item convention as Notes. Consume the parameter once and open the existing form only with Habits enabled. A server without this link still opens Habits. Quick Add would create an ordinary task.

## Risks / Trade-offs

- A lock can arrive between draw and tap. Check the latest publication before accepting a toggle. A locked view shows no item details.
- A missed alarm can leave an old drawing. Use the existing day-start callback and recheck the day on tap.

The widget uses the existing Android list pattern and the web page keeps its header, menu, scroller and keyboard shortcuts. No new screen, operation, dependency or persistent task data. Collection size is limited by the published habit list.
