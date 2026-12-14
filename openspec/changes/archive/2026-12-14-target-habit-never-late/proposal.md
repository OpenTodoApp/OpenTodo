# Proposal

## Why

A target habit ("EGYM, 2 times a week") rests on a past day between check-ins: its series stands on the first day without a record, so after a rest day it sits in the past. Habits already say such a habit is never overdue, but the Today briefing ("EGYM is 2 days late"), the agent tools (`overdue: true`, `today_summary`) and the Android Today widget (under Earlier, in the overdue count) read the series date as a missed day, even after the week's target was met (#2948, #2910).

## What Changes

- The briefing leaves target habits out of its late fact.
- The widgets' Today list shows a target habit without an earlier date and leaves it out of the overdue count (the change @sibbl proposed in #2913).
- The agent tools never mark a target habit overdue; `today_summary` lists it under `due_today` while the period's target is open and leaves it out once met.

Unchanged: the series date and how a check-in records today (#2648); plain habits, which can be late; the Habits screen and the Today strip. No new op field, route, setting or dependency.

Roadmap: none; fixes GitHub issues #2948 and #2910.

## Capabilities

### Modified Capabilities

- `habits`: a target habit is never late.

## Impact

- `web/src/lib/views.ts` (`restsBetweenCheckIns`), `web/src/lib/briefing.ts`, `web/src/lib/shellPublish.ts`, `internal/agenttools/data.go`, `internal/agenttools/read.go` and their tests.
