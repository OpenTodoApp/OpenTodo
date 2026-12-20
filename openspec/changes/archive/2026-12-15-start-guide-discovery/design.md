## Context

The start guide (`first-run`) is a three-step sheet: first task, How do you want to work (with light or dark), Add more (the workspace feature tiles from `WorkspaceFeatures`). Settings → Features reuses the tiles. Completion and quick add already show toasts with an optional second control (`showBulkToast(..., { action })`).

## Decisions

### D1. One line per tile, from one table
`lib/features.ts` gains `featureLine(id)`: one short line per switchable feature, everyday words, no method vocabulary (first-run "Plain words in the start guide"). `WorkspaceFeatures` takes `described`: the guide and Settings → Features pass it; the Workspaces → Features tab keeps name-only tiles (workspaces "Workspace features" says no description there, and it is an admin's page). With `described` the tiles follow `FEATURE_DISCOVERY_ORDER` (the survey's most-missed first); without it they keep `FEATURES` order. The grid stays two columns below 640 px and three above; a line wraps to at most two lines at 390 px.

### D2. Method after features
Steps: task, more, work. The method choice is the most abstract decision; seeing the features first gives it context and makes Add more the step people actually reach (many close the guide early). Theme stays with the method step. "Skip this step" on Add more is not needed (Continue writes nothing); the work step keeps Continue and Skip. The Settings row's line becomes "Add a first task, add more, choose how you work".

### D3. Suggestions ride on existing toasts
A suggestion is the `action` of the toast the person's own action already shows (the completion's Undo toast; for an add, the toast the tip shows in place of none). It never adds chrome, never opens on its own and never blocks. The completion keeps its Undo.
- Habit: after `completeWithUndo` completes an occurrence of a series with a calendar rule (`habitRule`), not a habit and not graduated, whose series now holds at least three completed records, while the workspace allows Habits and the person's Habits choice is not `off`. The action runs `trackAsHabit` (which writes `habits: "on"` while undecided, as the repeat editor's switch does) and says "Tracked as a habit".
- Repeat: after a list's quick add creates a top-level task with no rule and no date, when at least two other top-level, non-recurring tasks with the same title (trimmed, case-insensitive) were completed in the last 35 days. The median gap between their completion days picks `every day` (≤ 2 days) or `every week` (otherwise). The action runs `recurrenceUndoable` and shows its Undo. An add with a date is left alone, so the Inbox's "where it went" toast is never replaced.

### D4. Once per account: `user_prefs.tips`
A comma-separated list of tip ids already offered (`habit`, `repeat`) or hidden (`features`, D6), written as one op when the toast is shown, before any action. Additive string, default empty; clients keep unknown ids. Offline it goes through the outbox; two devices offering different tips offline converge by last-writer-wins, so one tip may be offered once more, which is harmless. The check reads the local row, so it costs no request.

### D5. One Help page
`docs/what-else.md`, section Get started, screen id `first-run/more`, one heading and one example per feature plus Next (the Open Loops method's next action), each linking to its guide. Add more links to it ("What each one does") through `openHelp`, so the guide stays open behind the Help panel, like "What is Open Loops?".

### D6. What is off, in sight: "n more features"
Suggestions only arrive at certain moments, and Settings is where people do not look. The sidebar's footer, beside the bell (the row of things about the app: account, assistant, notifications), gets a quiet button with the `blocks` icon and a small, unfilled number: the features the current workspace has off. Its name and tooltip read "7 more features". It stays out of the destinations and projects, where the work is. It opens a sheet with the same described tiles as Add more. It shows only to the workspace's owner and admins (the people who can turn features on), never on a demo or in All workspaces, and leaves when every feature is on. "Hide this button" in the sheet writes `features` into `tips` (D4), so it is hidden on every device; Add features in More and Settings → Features stay.

## Interface budget

No new chrome: the Add more step gains one line per tile and one link; the guide stays one sheet at most two thirds of a 390×844 screen (the tiles scroll inside it as before). Toasts gain no row. The sidebar footer gains one icon button while something is off; the destinations and their count are untouched. No shortcut or scroll region is added.

## Data model

`user_prefs.tips` (string, `""`), additive, declared once in `internal/sync/ops.go`. No other field. No dependency; no effect on image size or memory.

## Risks

- A suggestion shown once can be missed: the toast is held on hover and focus, and the Help page and Settings → Features stay.
- Title matching is exact after trimming and case-folding, so "Call mum" and "Call mom" never match: fewer, surer suggestions.
