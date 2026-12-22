# Design

## Filter state and module

`web/src/lib/taskViewFilters.ts` owns the pure model: the per-view stored state (`TaskViewFilterState`), parsing persisted device values, label-name grouping (`类型:需求`, `类型/需求`, `需求`; `端:大屏`, `APP`), overdue and due-window bucket rules, the default deadline comparators, and `filterTaskView`. Each view persists under its own device key (`unfinished.filters`, `in-progress.filters`) and never syncs, like Completed's display options. A task is filtered after the view's partition and existing filters, before grouping, so rows, counts and the header agree.

Within a condition selected values are OR; conditions are AND. Fixed label groups match by parsed label name (so the options work before any label exists in the library) and are separate groups (Type AND Side); the remaining live labels are another multi-select group.

## Interface

`web/src/app/task-filters/TaskViewBar.tsx` adds a search button and a filter button in the header, following `completed/CompletedBar.tsx`; the panel remains lazy-loaded. The panel uses the existing Combobox and chip controls; the section choices follow the selected projects. `TaskViewFilterSummary` renders at the top of the list while any condition is active, with the result count and **Clear filters**. The sidebar counts read the unfiltered partition and stay untouched.

Rows receive `deadlineColumn` through `RowContext`/`TaskRow`, showing `deadline` as a date in the row's facts (`data-row-cell="deadline"`) and including the accessible label "Required completion date". The default order lives in `lib/listGroups`' `tasksForView`/`patchViewTasks` through the pure comparators.

## Impact

- Web only: no op field, route, server, env var or dependency changes.
- Size: one lazy panel chunk like the Completed panel; no first-load budget change beyond the fork's view additions.
