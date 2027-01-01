## Context

The completion sequence (motion-v2 D2, D3; `web/src/app/motion.ts`) already separates the write from the animation: `markCompleted(id)` is called just before the completion's op is written and keeps the row on screen as a *departing* row for the moment (400 ms; 120 ms under reduced motion; not at all under no motion). Counts, selection and drops skip a departing row. `cancelDeparture(id)` ends the departure when Undo is chosen during it, and the row fades back in. The Undo toast and the reopening op come from the completion's undo handler (`completeWithUndo`).

The completion sound (`task-completion-sound`, still open) set the pattern for a feedback preference: an additive, non-content `user_prefs` field with explicit `on`/`off`, a switch in Appearance beside Haptic feedback, missing values read as off.

## Goals / Non-Goals

**Goals:**
- An opt-in pause between the tick and the collapse, with a second tap that takes the tick back.
- No change for anyone who leaves the switch off, and none to the write, the counts or Undo.

**Non-Goals:**
- Changing the sequence's look, adding a pause length setting, or pausing bulk, routine, API or remote completions.

## Decisions

### D1. The pause lives in the departure, not in the write

`markCompleted(id)` gains the pause when the preference is on: the departure starts in a new `hold` phase for `PAUSE_MS`, then runs the existing `leave` phase (or the reduced-motion fade, or an instant removal under no motion). Because the row is already a departing row during `hold`, counts, selection, keyboard focus and drop targets skip it with no new code, and nothing about the op changes. Under no motion today `markCompleted` returns at once; with the pause on it keeps the row for `PAUSE_MS` and then removes it without animation.

Alternative considered: delaying the op until the pause ends (as some apps do). Rejected: it breaks "The write does not wait for the animation" and the offline guarantees, and makes a crash during the pause lose the completion.

### D2. One length, about one second

`PAUSE_MS = 1000`. Long enough to see the filled check and the strike-through after the 400 ms moment, short enough that clearing a list stays brisk. The design system's three durations (`design-system`: 120, 250, 400 ms) govern transitions; the pause is a hold with no transition of its own, so it is a named constant beside `momentMs()` rather than a fourth duration token. It is checked against the recording in #2579 and on a phone during apply, and recorded here if it changes.

Alternative considered: a setting for the length. Rejected: one more control for a small difference (the bar is "simple purpose, simple design").

### D3. A second tap is Undo

During `hold` the row's check stays interactive and runs the same undo handler the toast runs: `cancelDeparture(id)` plus the reopening op, applied locally first. The departing row's other inputs stay off. After the pause the check is gone with the row, and Undo stays in the toast for its five seconds as today.

### D4. Which completions pause

Every single-task completion the person makes on this device goes through `completeWithUndo` (`web/src/app/undoable.ts`), the only caller of `markCompleted`: list rows (the check, the complete key, a swipe), and also the dashboard, Plan, Triage, calendar slots and the assistant's task blocks. The pause applies wherever that surface draws departing rows, as the 400 ms moment already does; a surface that does not draw them is unaffected. Apply checks each of these surfaces. The selection bar, routines, the API and remote ops do not call `markCompleted` and keep their behaviour. Repeating tasks and habits roll forward in place and never depart, so they are unaffected.

### D5. The preference

`user_prefs.completion_pause`, `on` or `off`, declared once in `internal/sync/ops.go` `Schema` (kind string, default `""`), regenerated with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`. Read like `completionSoundOn`: only an exact `on` enables it. The switch is a `SettingRow` in `AppearanceSection.tsx` beside the other two, its label through `t()` in every catalog.

## Data model, size and interface budget

- Data model: one additive non-content field on `user_prefs`; no rename, no migration. Offline: the switch writes locally first and converges by last-writer-wins; the pause itself is presentation only and needs no connection.
- Container image and server memory: unchanged; no dependency. First load: a few hundred bytes; `make bundle-budget` must pass.
- Interface budget (`docs/interface-guide.md`): one settings row; no list chrome, task property, sidebar destination, scroll region or shortcut.

## Risks / Trade-offs

- **The row holds focus or the cursor.** A departing row is already skipped by the cursor (motion-v2 D3); the three-in-a-row scenario covers the keyboard path.
- **Interaction with the open `task-completion-sound` change.** Both add a switch beside Haptic feedback and a `user_prefs` field; whichever lands second rebases its Appearance row and its op schema regeneration. They do not overlap in behaviour (sound plays at the tick, the pause changes when the row leaves).
- **A list that re-sorts during the pause.** The departing row keeps its place by the same mechanism the 400 ms moment uses; a longer hold makes a resort more visible, so apply checks Today and a project sorted by date.
