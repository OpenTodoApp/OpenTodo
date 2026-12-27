# Proposal

## Why

A daily habit not kept yesterday ("Drink water", 6 of 8 glasses) makes Today's briefing say "2 tasks are late" (#3482). The habit is not late, it was missed: the Habits screen and the Today strip already mark the day as missed, and a check-in today records today. Worse, with Habits on, Today's list leaves habits to the strip, so the briefing's "select them in Today" link selects nothing a person can see. Target habits were already never late (#2948); every habit should be.

## What Changes

- No habit reads as late or overdue where late tasks are named: the Today briefing, the widgets' Today list and its overdue count, and the agent tools (`overdue` on a task, `today_summary`).
- `today_summary` lists a habit whose series date is past under `due_today`; a target habit still leaves the list once its period's target is met.

Unchanged: the series date and how a check-in records today (#2648); missed days on the Habits screen, the strip and the month grid; Today's Earlier group and the app badge while Habits is off (habits are then listed as tasks). No new op field, route, setting or dependency.

Roadmap: none; fixes GitHub issue #3482.

## Capabilities

### Modified Capabilities

- `habits`: a habit is never late (was: a target habit).

## Impact

- `web/src/lib/views.ts` (`neverLate`, replacing `restsBetweenCheckIns`), `web/src/lib/briefing.ts`, `web/src/lib/shellPublish.ts`, `internal/agenttools/data.go`, `internal/agenttools/read.go` and their tests.
