# A repeating task done today leaves today's focus

## Why

GitHub issue #3192: a habit or repeating task in today's focus stayed there after it was checked in or completed, because completing a repeat rolls the series row forward and keeps it open. The row then showed its next date, and each click on its checkbox rolled the series one more cycle ahead, past the Habits strip's guard against answering ahead.

## What Changes

- Today's focus treats a repeating task or habit whose occurrence was completed, checked in or skipped today as done: it leaves the group, as a completed task does.
- Close the day counts it among the focus done.
- Nothing is written: the check reads today's completed occurrences.

No new op field, no route, no environment variable.

ROADMAP.md: none (a bug fix from an issue).

## Capabilities

### Modified Capabilities

- `weekly-review`: Today's focus on Today.
