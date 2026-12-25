# Proposal

## Why

A user asked (Discord, 2026-12-25), coming from Todoist: their start view is a saved view of what is overdue, due today and in the next days, and once they leave it the only way back is its row low in the sidebar. They also asked that completing a repeating task say when it comes back, so they need not open it to check.

## What Changes

- **`g` then `Shift+V` opens the start view.** The registry gains `go.start` (global scope): the screen this device opens on launch (Settings → Tasks → Start view: a built-in screen, a saved view, a project, a display or the last list used), resolved the same way as a launch and as choosing the Tasks space. The command palette offers it as "Go to start view". `g v` is Views, so the start view takes the shifted V, like `g` then `Shift+H` beside `g h`.
- **Completing a repeating task names its next date.** When one task is completed and its series moves on, the completion toast reads "“{title}” completed. Next: {when}", with the next date in a row's words (Tomorrow, Friday, 28 Nov, with its time when it has one). The native list screens show the same words, since their toast is the web app's message. The undo history and the feedback after Undo keep the plain "“{title}” completed".

Out of scope: a bottom bar on the phone that holds a saved view (its own change); several tasks completed at once (their toast keeps the count); a series that ends with this completion (nothing comes next).

Roadmap: none; two refinements of shipped behaviour (`custom-views` start view, `recurring-tasks`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-shortcuts`: a new requirement, "Go to the start view".
- `recurring-tasks`: a new requirement, "The next date after completing".

## Impact

- `web/src/lib/shortcuts.ts` (`go.start`), `web/src/app/Shell.tsx` (its handler), `web/src/app/palette/registry.ts` (the command), `web/src/lib/undoActions.ts` (`completeUndoable` returns the toast's words), `web/src/app/undoable.ts`, `web/src/lib/intents/tasks.ts` (native answer), catalogs, `docs/keyboard.md` (generated), `docs/repeat-rules.md`.
- No op, field, route, setting or dependency. Both work offline: the start view is device state and the next date comes from the batch just written.
