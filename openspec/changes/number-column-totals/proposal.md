# Totals for Number fields in the Columns layout

## Why

GitHub issue #3301, from discussion #3291: someone tracks credit-card payments as repeating tasks with a Number field ("Minimum payment") and wants the amounts added up; the same need applies to billable work. The Columns layout shows one read-only column per field but never adds them up.

## What Changes

- A **Total** row under the **Number** columns of a project's Columns layout.
- It sums the values of the open tasks drawn in the list: completed tasks and their Completed group are left out, and subtasks count as they are shown (folding a parent hides its subtasks from both the list and the total).
- One cell per Number column, the other columns empty; the task column reads "Total"; figures are tabular, formatted with the same locale number format as the cells and shown in a muted tone.
- Values that do not match the Number type are skipped. The row is hidden when no open task drawn holds a numeric value in any Number column.
- Computed on the device from local data: no operation is written, no schema change, works offline and in encrypted accounts.

Out of scope: arithmetic in a value (`120+35`), averages, percentages or formulas; saved views (they have no Columns layout); phone and native screens (no Columns layout there). No new op field, route or environment variable; advances no ROADMAP.md item.

## Capabilities

### Modified Capabilities

- `custom-fields`: a total row under Number columns in the Columns layout.
