## Context

A completed occurrence of a repeating task is its own task row, an *occurrence record* with `series_id` naming the series (docs/recurrence.md). A project's completed tasks reach the list through `completedBySection` (Completed group, board column, counts) and `withCompletedInPlace` (kept in place).

## Decisions

**D1. One completed occurrence per series, the latest.** Both functions keep, of the completed records sharing a `series_id`, the one with the latest `completed_at` (ties by id), and keep every other task. `completedBySection` decides across the whole project, not per section, so a series whose records sit in different sections still shows one. The issue's "until the next one is due" is left out: the latest tick stays until the next tick replaces it, which needs no clock and keeps "I just did it" visible.

**D2. Incremental updates.** `patchCompletedBySection` returns null (work it out in full) when a changed row is a completed occurrence record, since one record can hide or reveal another.

## Data model

None. Presentation only; nothing is written.

## Interface budget

No new chrome, property or shortcut; lists only get shorter.
