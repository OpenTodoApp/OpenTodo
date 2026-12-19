# Proposal

## Why

People who say "my brain wants to parse everything on the screen" keep asking for less, not more. On Discord a user wrote that the phone's Today "is sleek, but also overwhelming… my ADHD loses it when there's multiple things like this on the screen" (2026-12-02, asked again 2026-12-11); another asked to hide Today's glance cards (#2628); the owner's own word for the phone was "too dense". `quiet-interface` and `header-diet` removed what nobody needed. What is left is useful to many people and noise to some, so it needs a choice, not another removal.

## What Changes

- **Quiet mode**, one switch in **Settings → Appearance**, personal and synced to the user's devices like density. Off by default.
- While it is on, every screen on every device shows the same components with fewer properties visible:
  - **No numbers that ask for attention:** no counts in the sidebar or the tab bar, no badge on the app icon, no progress percentages, rings or "n of m" on lists, projects and Today.
  - **Today is a title and a list:** no glance cards, no briefing sentence, no "Done today" group.
  - **One line per task:** the title, and the date or time only when the task has one; no project, labels, subtasks count or repeat under it. The task page still shows everything.
  - **Calm colour:** priority stays as the circle's mark, never as a filled colour; project colours stay in the sidebar only.
  - **Nothing moves on its own:** no celebration, and controls do not appear or hide while scrolling.
- Nothing is hidden that cannot be reached: every property, count and card is one tap away on the task page, the project menu or Statistics.
- **What stays:** reminders and assignments notify as before; overdue tasks still say so in words.

Out of scope: a second design, per-screen quiet choices, notification batching (the calm digest is in the long range), and any change to data. Not **BREAKING**. Advances ROADMAP.md short range: "Calm and simple by default".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: a quiet mode preference.

## Impact

- Data: one additive personal preference, `user_prefs.quiet` (`""` or `"on"`), declared once in `internal/sync/ops.go` `Schema`. Offline: applied from the device's copy; convergence: last writer wins like every preference.
- Web: the row, list header, sidebar, tab bar, Today and app badge components read one flag; `budget.json` gains the quiet budgets the layout check measures.
- Shells: the app icon badge and native Today follow the preference through the bridge.
- No dependency, no new route.
