# Design

## Decisions

- **D1 — Multi-action per side (0 to 3 actions each).** `SwipeActionsConfig(right: List<SwipeAction>, left: List<SwipeAction>)` stores up to 3 ordered actions per direction in `Prefs.swipeActions` (device-local, never synced). Defaults match OpenTodo's built-in gestures (`right = [COMPLETE]`, `left = [EDIT_TITLE, SCHEDULE]`).
- **D2 — Gesture ergonomics.**
  - 0 actions on a side: swiping that direction is ignored.
  - 1 action: swiping past commit threshold (68 px) highlights the action with a haptic tick and executes it on release.
  - 2–3 actions: a short swipe snaps open a color-coded action tray beside the row so the user can tap any configured action; a full swipe (≥ 165 px) expands and fires the primary (first) action immediately on release.
- **D3 — Zero task semantics in Kotlin; op-log native execution.** Every action (`COMPLETE`, `SCHEDULE`, `TODAY`, `TOMORROW`, `NEXT_WEEK`, `EDIT_TITLE`, `PRIORITY`, `MOVE`, `LABELS`, `DUPLICATE`, `DELETE`) delegates to OpenTodo's own task row completion button or `[data-action="..."]` context-menu handler in the web app, preserving ops, Undo toasts, and sync across both current and older servers.
- **D4 — Native Kit Settings UI.** `SwipeActionsActivity` renders with `ProvideKit` + `Sheet` and is launched from an injected Settings card in **Settings → General → Tasks** and **Settings → Appearance → Task details**; saving pushes the new configuration live to the WebView on resume without reloading.
- **D5 — Data model & size.** No server, op-log, or third-party dependency change; no new Android permission.
