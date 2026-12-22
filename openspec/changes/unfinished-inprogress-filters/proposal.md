# Unfinished and In Progress filters

## Why

**Unfinished** and **In Progress** currently list every task in their partition with no way to narrow it. People triaging overdue work or planning what is due soon have to scan the whole list, unlike **Completed**, whose own controls already narrow by project, completion method, release and search.

## What Changes

- **Unfinished** and **In Progress** each gain a filter control beside a keyword search, matching the Completed view's controls and applying offline on this device:
  - **Common conditions:** keyword (title and description), project (multi-select, including **No project**), section (multi-select, offering the chosen projects' sections and **No section**), assignee (multi-select, including **Unassigned**), labels (the fixed **Type** 需求/优化/缺陷 and **Side** 大屏/后台/APP groups, plus other live labels), and required completion date (`deadline`) from/to.
  - **Unfinished:** days overdue (1–7 days, 8–30 days, over 30 days).
  - **In Progress:** due window (due today, due within 7 days, due this month, later, no deadline).
- Multi-select values within one condition are OR; conditions combine with AND. The header and the view remember the choices per view on this device.
- While any condition is active, the page top shows the active conditions, a **Clear filters** button and the live result count. Filters only narrow the list; the sidebar counts do not change.
- Rows show the required completion date as a date column. The default order is most overdue first for **Unfinished**, and soonest deadline first with undated tasks last for **In Progress**.

## Out of scope

Changing the partition rule, the sidebar counts, the Completed view's own controls, or adding filters to other built-in views.

## Capabilities

### Modified Capabilities

- `built-in-views`: adds the query conditions and default ordering for the Unfinished and In Progress views.
