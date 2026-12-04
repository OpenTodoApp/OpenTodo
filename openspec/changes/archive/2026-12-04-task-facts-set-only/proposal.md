# Proposal

## Why

The interface guide's rule 3 says: show what is set, offer what is not; a task shows at most seven things by default. The task page breaks it.

- On a 1280 px screen, a repeating task with one date lists about eleven faint rows for what it does not have ("Set a start", "Set a deadline", "Add a reminder", "Set a priority", "Add an estimate", "Assign to me", "Add a blocker", "Add a place"…), under four headings, one of them a "Project" heading over a "Project" row.
- On a phone the same facts become about thirteen pill buttons between the facts and the comments.
- The docked panel (the Inbox at 1280 px) already does it right: the set facts, then one Add menu.
- The History tab opens a task's creation into one bordered card per field, internal fields included ("Position — → 1796337093597", "Created at"), each with "Restore this value".

`budget.test.tsx` was meant to hold the seven-item limit, but it counted only rows not in the quiet tone, so the eleven unset rows passed.

## What Changes

- **Task page facts column**: only facts with a value, as labelled rows in up to four groups without headings, then one **Add** menu offering the unset ones. A fact picked from Add shows its row with its editor open, and leaves again if closed empty.
- **Phone task page**: the facts it has as card rows; the last card ends with one **Add** row that opens a sheet with the unset facts and Attach. No chips, no separate Attach chip, no Do row for a task without a date.
- **History**: the creation version is one line, "Created by *name* · *time*", never expanded; position, creation time and completed-by are never shown; a version of bookkeeping alone is left out. Restore is offered only on later changes.
- **Budget test**: counts every fact row, and fails on a row in the quiet tone or a second Add.
- The unused stacked branch of `TaskFacts` (a phone always draws `PhoneTaskPage`) and its "More properties" are removed.

Out of scope:
- The docked panel (`Facets`), which already follows the rule.
- The anonymous shared task page (`task-page` screen), a different component.
- Project history (`HistoryPanel`).
- Any change to the op log, the history API or stored data.

Advances the ROADMAP's interface-budget work (interface guide rule 3); no ROADMAP item of its own.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: "Task detail panel" and "Task facts column": set facts only, one Add menu.
- `phone-ui`: the chips become one Add row; the bar's Attach note and the look requirement's tiles follow.
- `trash-and-history`: the creating version is one line; bookkeeping fields are hidden.

## Impact

- `web/src/app/task-detail/`: `TaskFacts.tsx`, `useTaskFacts.tsx`, `AddFactMenu.tsx` (new), `TaskPageView.tsx`, `HistoryTab.tsx`.
- `web/src/phone/`: `PhoneTaskPage.tsx`, `PhoneTaskView.tsx`, `FactRow.tsx` and their stories.
- `web/src/lib/historyVersions.ts`.
- Tests: `budget.test.tsx`, `taskPage.test.tsx`, `energy.test.tsx`, `precisionPhone.test.tsx`, `phoneScreens.test.tsx`, `phoneCalm.test.tsx`, `historyTab.test.tsx`, `historyVersions.test.ts`.
- Locales: "Created by you" added; "More properties" and "Edit labels" removed.
- `scripts/ux-audit/layout-screens.mjs`, `scripts/docs-screenshots.mjs`, `docs/interface-guide.md`, `docs/task-panel.md`, `docs/task-history.md`.
- No dependency, no server change, no new environment variable.
