# Design

## Context

The phone already receives device-local widget publications with the engine’s workspace, saved-view and lock decisions. Android notifications can outlive a view, a task or an account.

## Goals / Non-Goals

Support one optional selection per device. Keep task filtering, schedule interpretation and writes in the engine. Avoid a foreground service and any new polling.

## Decisions

1. Use the existing widget list projections. A second database or an extra saved-view publisher could expose stale rows when a workspace changes. Persist only the selected identifier and a generation for invalidating old actions. Keep task and list names out of preferences for the pin.
2. Use the existing list overflow menus and a flat row in notification settings, backed by an optional foreground shell method. The system tile and notification open the same native single-choice control. Avoid inspecting a page’s DOM or injecting controls into other menus. Existing Settings rows, list headers and scroll regions stay within the interface budget. No new top-level page, header button, destination or shortcut.
3. Use a private, silent notification with the platform’s public version. Revalidate each immutable action against the current selection, lock state and visible rows. Then use the widget’s dated offline queue. A pinned notification has its own channel so disabling it cannot disable reminders.
4. Sign-out, account removal and server changes invalidate the pin. Boot restores only an opted-in selection. Losing permission or the chosen list must never substitute another list.

## Risks / Trade-offs

- Android may clip the expanded notification. Limit it to five rows and keep the header linked to the full list.
- A delayed click can refer to an older publication. Reject unrecognised or obsolete targets. Keep configuration available from the system tile even with an older web app.

There are no new dependencies, mandatory settings or server changes. The one device preference and the bounded notification reuse existing app storage and task operations.
