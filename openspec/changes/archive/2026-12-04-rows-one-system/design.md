# Design

## Context

`TaskRow` (`web/src/app/TaskRow.tsx`) draws every list row. The list decides once whether it shows the time column (`hasTimeColumn`), and each row then kept a `--row-time-w` cell, empty or not. Group bars are `ListGroupHeader`; a project's group passed `hue` (`projectHue`), which also made the header keep the bar's columns on a phone while other groups became quiet headings. What a heading implies reaches the row through `ListRow.implied` from `listGroups()`.

## Goals / Non-Goals

**Goals:**
- One row and one group bar in every list, at one left edge.
- Remove, rather than add: no new component, string or preference.

**Non-Goals:**
- The phone's own rows (`web/src/phone`), page headers and navigation.

## Decisions

### D1. No Inbox source line

`SourceLine` and `lib/taskSource.ts` go, with their strings. The Inbox row shows the origin in its trailing group like every list. When the task was created is in its History; where it came from is the origin item and the task page.

Considered: keeping the line for tasks with a real source (mail, a page) only. Dropped: two kinds of Inbox row is the inconsistency this change removes, and the origin item already says it.

### D2. The time column stays a fact of the list

First built as a per-row cell (a row without a time took no room); the review found that it made titles start at two places in a mixed list (Today, a project with one timed task). Reverted: the list decides the column once (`hasTimeColumn`, like `useUnusedSlots`), a list with no timed row has none and its titles start after the checkbox, and a list with any timed row keeps `--row-time-w` on every row. Below 768 px a row still shows its time only when it has one (phone-row-titles), unchanged.

### D3. One neutral group bar

`ListGroups` and `ViewResults` stop passing a project's hue; `projectHue.ts` goes. A project's group keeps its icon. On a phone the project group then renders as the same quiet heading as the Inbox group. `ListGroupHeader` keeps `hue` for coloured sections.

### D4. A heading's project is implied

The project-grouped branch of `flatGroups` (Anytime, Assigned, Someday, a label's view) marks its rows `implied.project`, so `showProject` is false under them, as for Today and saved views grouped by project.

### D5. Completed: count pill and header search

The logbook's groups lose their `note` ("n done"), so the bar shows the count pill, read as "n completed tasks". `CompletedSearch` becomes a header `IconButton` with a `Popover` holding the field, beside the display button, marked while it holds text; the field is no longer in the quick add's slot.

### D6. Trash rows

On a phone the Trash draws each item through `ItemRowDrawContext` as the phone's `PhoneRow` (a `mark` in the check's place, the menu as its `end` with a 44 px target, a tap or a hold opening the menu). No row is the cursor until the keyboard or a click picks one.


The Trash keeps its own list (it mixes tasks, projects and notes, which `TaskRow` cannot draw) but takes the row's geometry and tokens: the 8 px inset, the mark in the 20 px checkbox slot, `row-pad`, `row-hover`, `row-selected`, the title and one muted line, no divider or card. Restore and Delete permanently are an `ActionMenu` at the row's end (`hover-reveal`: shown on hover or focus, always on touch), with their keys. Empty Trash is a `MenuItem` of the header's overflow. The inline confirmation is unchanged.

### D7. Week heads and blocks

`DayHeader` shows the capacity line only in the Day view (`!showName`); in the Week an overfull day's head takes a quiet tint (`bg-danger-soft`, or `bg-warning-soft` over with meetings) with the state in screen-reader text, so the one over-capacity sign stays without the figures; `WeekAgenda` drops it (and its now unused `prefs`, `tasks` and `meetings` props). A task block clamps its title to the lines its height holds (16 px each, after the time line from 30 px). A slot's name no longer shrinks before its count; the count truncates instead.

### D8. Plan title

From today: "Next n days". Anchored elsewhere: the date range alone. The grid shows each day, so the title no longer repeats the range.

## Interface budget

Nothing is added: no chrome row (Completed loses its search row, so its first group follows the header), no task property, no sidebar destination, no scroll region, no shortcut. The Trash's row menu reuses the existing `r` and Delete keys.

## Data model

None. No op, field or API change; everything is presentation computed on the device, the same offline.

## Risks / Trade-offs

- [Inbox rows lose "how long ago"] → History keeps it, and Process the Inbox shows the task.
- [Dependencies, image size, memory] → none added.
