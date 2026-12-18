# Proposal: Habit series in the weekly review

## Why

The weekly review's task lists (`reviewSteps` in `lib/review.ts`: Inbox, Look back overdue, Look ahead, Someday) are built from counted open tasks, so an overdue habit series appears as an overdue task with task actions — the same wrong surface as Close the Day, which was fixed separately. Habits already have their dedicated weekly-review section (ReviewHabits, Look back).

## What changes

- `reviewSteps` excludes habit series (`habit: true`) from its inbox, overdue, ahead, and someday lists and counts. Habits remain in the review's Habits section.
- No change to habit logging, streaks, Statistics, or the project walk.

## Out of scope

- Showing habits as a strip inside the weekly review task steps (exclusion alone, per user approval).
- Close the Day (fixed separately in `habit-review-exclusion`).

## Roadmap

No new ROADMAP.md item; this completes the habits separation within the Habits/Review area.
