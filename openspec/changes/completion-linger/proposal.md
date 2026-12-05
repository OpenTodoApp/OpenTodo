## Why

Ticking a task plays the completion sequence (`task-list-presentation` "Completion feedback"): the check fills, the title is struck through and the row collapses, all within 400 ms. That is quick by design, but some people want a moment to see the tick land before the row leaves, as in Things 3, and to take it back with a second tap rather than reaching for the toast (#2579). The completion sound and haptics answer the same wish with sound and touch; this is the visual side.

## What Changes

- A **Keep ticked tasks a moment** switch in Settings → Appearance, beside Haptic feedback and Task completion sound. Off by default, so nothing changes for anyone who does not turn it on; synced to the person's other devices like those two.
- With it on, a task ticked from its row (the check, the complete key, a swipe) stays in place, checked and struck through, for a short pause before the existing sequence collapses it. A second tap on its check during the pause reopens it, as Undo does.
- The completion is still written at once, counts still update at once, and the Undo toast still enters at once: only the row's leaving waits.
- Reduced motion keeps the pause and fades instead of collapsing; no motion keeps the pause and then removes the row without animation.

## Out of scope

- The look of the sequence itself (the fill, the pop, the strike-through): unchanged.
- Bulk completions (the selection bar, routines, the API, other devices): they leave as today.
- A configurable pause length: one length, chosen in design.
- Repeating tasks and habits, which roll forward in place instead of leaving: unchanged.

ROADMAP: no listed item; it rounds off the completion feedback alongside the open `task-completion-sound` change, and follows `mobile-native-feel`'s rule that a feel change works on the web and in both phone apps.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: a new requirement for the **Keep ticked tasks a moment** switch.
- `task-list-presentation`: "Completion feedback" gains the pause and the second tap.

## Impact

- Data: one additive, non-content field on `user_prefs`, `completion_pause` (`on`/`off`), declared in `internal/sync/ops.go` `Schema` and regenerated with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`. Missing or unknown values read as off. Nothing **BREAKING**.
- Web: `web/src/app/motion.ts` (the departure's timing), the row's check (a second tap during the pause), `web/src/app/AppearanceSection.tsx` (the switch), copy through `t()` in every catalog.
- No shell, server route, dependency or environment change.
