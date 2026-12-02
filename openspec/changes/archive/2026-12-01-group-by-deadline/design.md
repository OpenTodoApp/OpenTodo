# Design

## Context

Grouping is one function, `groupTasks` in `web/src/lib/views.ts`, used by saved views, the New view page, project lists, label pages, the Inbox and Today's chosen groupings. Each page lists the groupings it offers (`DISPLAY_KINDS` in `listDisplay.ts`, `GROUP_BY_OPTIONS` for views) and reads any other stored value as its default.

## Decisions

### D1. Everywhere a list groups, not only Today

The issue asks for Today. Adding the option to one page's list costs the same as adding it to all of them, because they share `groupTasks` and the panel. Offering Deadline next to Due date on projects, labels, the Inbox and views keeps one meaning of "Group by" across the app; Today, which has no Due date grouping (its own tasks are all due today), gets Deadline after Project. Upcoming stays without Group by: its days are its groups. With Start with Today, Upcoming's Today portion follows Today's grouping; grouped by deadline it would show Tomorrow and later deadline groups right above Upcoming's own Tomorrow and days, so there it falls back to one Today group, as under None.

### D2. The buckets of the due-date grouping

The groups are the due-date grouping's: the passed days in one group, **Earlier**, then Today, Tomorrow, one group per later date, and the tasks without a deadline last, under **No deadline** (the due grouping's last is No date). One helper builds both, so their days and headings never drift apart.

"Overdue" was considered for the passed deadlines, since the countdown turns red then, and rejected: the interface never calls the user's tasks overdue (`task-list-presentation` "Words for tasks that are late"; `i18n.test.ts` checks it), and the countdown on each row already says how late (`2d over`).

On Today only, the passed group is headed **Deadline passed** (an existing string, the urgency breakdown's): Earlier is already Today's first group, holding the tasks due before today with Move all to today, and two groups of one name would read as one split in two. The words-for-late-tasks requirement gains this one exception, like the countdown's `nd over`; it is not "overdue".

`today` is the logical today the page already passes in (the day start applies). The due date plays no part. Within a group the page's order applies, as in every other grouping; a project's subtasks stay under their top-level task whatever their own deadline.

Deadline group keys carry a `deadline:` prefix (`deadline:today`, `deadline:2026-10-20`, `deadline:none`) so folding a deadline group on a page never folds the due-date group of the same name, which shares the per-page collapsed state.

### D3. Dragging: reorder only

Due-date groups do not take drops that set a date on project, label, Inbox and saved-view pages: a drag across them changes the order (and switches to Manual order) and keeps the grouping. Deadline groups behave the same. On Today, chosen groupings other than Project carry an empty day slot, so a line stays within the task's group; Deadline joins Priority and Label there. Setting a deadline by drag would be the only drop in a non-date view that writes a date, and a drop onto Earlier would need a made-up date.

### D4. Compatibility with older clients

Views, project prefs, label rows and user prefs store the grouping as a plain string (`group_by`, `today_group_by`, `inbox_group_by`) that sync never rejects. Every client reads it with a pick against its own list of options and falls back to the page's default without rewriting the field (`viewOptions`, `listDisplayOf`). An older client therefore shows a view grouped by deadline grouped by project, a project by section, Today by time of day and the Inbox ungrouped, and a rename or another option it writes leaves `group_by` alone, since each op names one field. The REST API, which rejects unknown values, gains `deadline` in its allowed set; a server older than the client still syncs the value, since sync is not validated. The op schema is unchanged. Its field comments for `today_group_by` and `inbox_group_by` still list the older values: they are generated into `web/src/generated/opSchema.ts`, so editing them would change the generated schema, and this change leaves it alone; `docs/sync.md` lists the full set.

### D5. Keyboard

`r g e`: `d` is Due date and `l` is Label, and `r o l` already orders by deadline; `e` is free in the `r g` sequence and in no other two-key continuation of `r`.

## Data model

No new field. `group_by` gains the value `deadline` on views, project prefs and labels, `today_group_by` and `inbox_group_by` on user prefs. Additive; no image size or memory effect, no dependency.

## Interface budget

One more choice in an existing select; no new chrome, rows, regions or properties. The shortcut is registered in the registry without a conflict (`shortcuts.test.ts`).

## Risks

- The same passed deadlines are headed "Earlier" on project, label, Inbox and saved-view pages and "Deadline passed" on Today. The difference is deliberate (D2): only Today has a second, due-date Earlier group to tell apart.
