# Proposal

## Why

Today can be grouped by time of day, project, priority or label, but not by deadline (GitHub issue 2264). A day planned on its due dates still has to be worked in the order things are due to other people, and that order is the deadline. Every other list that groups offers Due date but not Deadline either, although Order by already offers Deadline everywhere.

## What Changes

- **Group by: Deadline** wherever a list can be grouped: Today, a project's list, a label's page, the Inbox, and saved views (List and Board layouts, the New view page included). Upcoming keeps one group per day and no Group by; with Start with Today, its Today portion lists Today grouped by deadline as one Today group.
- The groups are the due-date grouping's, read from the deadline: **Earlier** (a deadline before today; the interface never says "overdue"; on Today, **Deadline passed**, since Earlier is already Today's first group), **Today**, **Tomorrow**, each later date, then **No deadline**. Today is the logical today, after the day start.
- A drag between deadline groups reorders and never changes the deadline, as between due-date, priority and label groups. On Today, a line stays within its deadline group.
- `r g e` sets it from the keyboard, where the panel offers it.
- `/api/v1/views` accepts `group_by` `deadline`.

Out of scope: a deadline grouping in Upcoming, dropping onto a deadline heading to set the deadline, deadline columns on a project's Board (it shows sections), and the phone's own screens (`web/src/phone` has no grouping). No ROADMAP.md item; it answers issue 2264.

No new field, no op schema change, no new environment variable. Not **BREAKING**: the grouping is stored in the existing `group_by`, `today_group_by` and `inbox_group_by` strings, which older clients read as the default.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `custom-views`: views group by deadline; the buckets, the API value and how an older client reads it.
- `list-display-options`: projects and label pages offer Deadline.
- `builtin-view-options`: Today and the Inbox offer Deadline; on Today a line stays within its deadline group.
- `keyboard-shortcuts`: `r g e` groups by deadline.
- `task-list-presentation`: "Deadline passed" names Today's passed-deadline group, an exception to the words for late tasks.

## Impact

- `web/src/lib/types.ts` (`GroupBy`), `views.ts` (`groupTasks`), `listDisplay.ts`, `listGroups.ts`, `shortcuts.ts`; `web/src/app/views/DisplayPanel.tsx`, `useDisplayKeys.ts`.
- `internal/httpapi/views.go`: the allowed `group_by` values.
- Catalogs: "Group by deadline" (the shortcut's description) in every language; the headings reuse "Earlier", "Today", "Tomorrow" and "No deadline".
- Docs: `docs/group-and-order.md`, `docs/arrange-built-in-views.md`, `docs/deadlines-and-start-dates.md`, `docs/filters.md`, `docs/api.md`, `docs/sync.md`; `docs/keyboard.md` is generated.
- Phone: the display panel is shared, so the phone's Display options offer Deadline with no change under `web/src/phone`.
