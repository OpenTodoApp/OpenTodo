## Why

GitHub issue #3334 asks for a board by due date (Today, Tomorrow, Rest of the week, Future) for weekly planning, where a drag moves a task's day and keeps its time. The maintainer chose variant A of the workbench proposal: a board template on the rule boards that exist, so each column's range and filter stay editable.

## What Changes

- New board offers **Week ahead**: four unpinned filters `due <= today`, `tomorrow`, `due > tomorrow & due <= this week`, `due > this week` (Today, Tomorrow, Rest of the week, Later) and one pinned board of them.
- An on-drop rule's `due` also takes `{in_days: n}` (0 to 365), so Rest of the week sets the day after tomorrow. The rule editor offers "Day after tomorrow". A drop keeps the task's time, as before.

## Capabilities

### Modified Capabilities
- `custom-views`: "On-drop rule" takes `{in_days}`; new "Week ahead template".

## Impact

`internal/sync/rule.go` (validation of `due`, additive), `web/src/lib/boardTemplates.ts`, `web/src/lib/rules/index.ts`, `web/src/app/RuleEditor.tsx`, docs `filters.md`, `api.md`, `sync.md`. An older server refuses a rule with `{in_days}` (400): server and web app ship together.
