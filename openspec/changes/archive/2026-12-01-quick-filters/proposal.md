# Proposal

## Why

Quick filters, GitHub issue [#2399](https://github.com/OpenTodoApp/OpenTodo/issues/2399). The Filter button of a list's header opens a tall menu: four duration choices, each with a second line, then **Filter…**, which opens a modal dialog for one query field. Inbox and Today have no query filter. The quick filters cannot be hidden or reordered, so someone who never estimates still sees four duration choices in every list.

## What Changes

- The Filter button opens one compact anchored popover (the existing `ActionMenu` surface): the quick filters as one-line checkable items, then **Custom…** and **Edit quick filters…**, then **Clear filter** while a filter is on. Below 640 px it is the same content as a bottom sheet.
- **Custom…** swaps the items for the query editor in the same popover: the query field, the parser's error and the label checkboxes. Every valid edit applies at once; Enter closes it, Escape goes back to the items. The modal dialog is gone from lists (the Calendar keeps its dialog). The chip of an active query opens the popover at this step.
- Inbox and Today gain the query filter of Upcoming and projects, each its own, per device.
- **Edit quick filters…** lists every quick filter with a checkbox and a move handle (Alt+↑/↓, or Move up and Move down from the handle); changes apply at once. Which quick filters show and their order is one synced preference of the account.
- On a phone the overflow keeps the shown quick filters as its "Filter by duration" group, in the person's order, and **Filter…** (Upcoming and projects, as before) opens the Filter menu as a sheet.

Out of scope: new quick filters beyond the four duration ones (the list is built so more can be added), saving a custom query as a quick filter (saved views do that), the Calendar's filter dialog. No ROADMAP.md item; it follows `phone-bar-overflow` and `project-query-filter`. Nothing is **BREAKING**: `user_prefs.quick_filters` is an additive op field, empty for every existing account, which reads as the four filters in today's order.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `filter-queries`: a new "Quick filters menu" requirement, a new "Query filter on Inbox and Today" requirement, and "Query filter on a project" opened from Custom….
- `time-blocking`: "Duration filter" offered from the quick filters menu, one-line items.
- `task-list-presentation`: "Phone header actions" with the Filter group and Custom….

## Impact

- Op schema: `user_prefs.quick_filters` (string), additive; generated `opSchema.ts`, schema fixture and the v1 surface.
- Web: `lib/quickFilters.ts` (parse, write), `task-list/ListFilter.tsx` (the menu, its two steps), `calendar/QueryFilterForm.tsx` (the editor shared by the step and the Calendar's dialog), `ActionMenu`'s `startPicker` also opens a step, `useListModel` query keys for Inbox and Today, `ListChrome` and `listExtras` wiring.
- Docs: built-in views, calendar filter, the phone notes of the interface guide; ten catalogs.
