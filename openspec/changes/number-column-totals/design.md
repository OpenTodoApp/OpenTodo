## Context

The Columns layout (`web/src/app/FieldColumns.tsx`, `web/src/app/task-list/ListGroups.tsx`) renders a project's open list rows as a table with one read-only cell per field definition; the Completed group stays a separate rowgroup after the open rows. Field values are local task data, so a total needs no new op.

## Decisions

### D1. Sum the open rows drawn in the table

`GroupedList` passes the tasks of the open rowgroups it draws in the columns table to `FieldColumnsTotalRow`; departing ghost rows and completed tasks kept in place are filtered out. Rows already follow filters, grouping, the shown subtasks and collapsed parents, so the total matches what the list shows. The Completed group is outside the sum. A Number field with no matching value gets no total and leaves its cell empty; when no Number column has one, the row is not rendered.

### D2. Format and tone match the cells, muted

Total cells use `formatValue` (the same `Intl.NumberFormat` locale formatting as cells) with `tabular-nums` and `text-muted`, and the task column shows `t('Total')`. The row uses `role="row"` cells inside a `role="rowgroup"` so assistive technology reads the label and each value; cells remain non-focusable like the rest of the table.

### D3. No arithmetic in the field, no saved-view total

Arithmetic compares a new input grammar with little gain; saved views have no Columns layout and fields differ across projects. Both stay out until a later proposal.

## Data model

None: no new op field, no schema change, no stored total. The sum is derived on the device, so it works offline and with encrypted accounts.

## Interface budget

No new chrome above the list, no shortcut and no new screen pattern: one row at the bottom of the existing table, under the open rows and before the Completed group. Main-entry bundle impact is negligible (a few lines in the existing FieldColumns component).

## Risks

Floating-point sums use JavaScript number addition, like the values themselves; the display keeps the locale format of the field cells.
