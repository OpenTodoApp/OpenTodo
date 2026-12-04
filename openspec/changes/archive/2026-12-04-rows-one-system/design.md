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

### D2. The time takes room only on a row with a value

`TaskRow` renders `TimeCell` only when it has a time, a slot, a part of the day or a deadline countdown to show; the list still decides the column once, so the width (`--row-time-w`) and what the column may hold are unchanged. Timed rows' times stack and their titles align; untimed titles start after the checkbox, at the group bar's label. Add lines (`AddLine`, `SubtaskAddLine`) no longer reserve the column. `rowIndent` stays one checkbox and its gap per level, so the checkbox-to-title gap is constant.

Considered: keeping the column only on Today. Dropped: Today is where a timed row beside untimed ones is most common, so the jump would stay where it is seen most. On a phone this was already the rule.

### D3. One neutral group bar

`ListGroups` and `ViewResults` stop passing a project's hue; `projectHue.ts` goes. A project's group keeps its icon. On a phone the project group then renders as the same quiet heading as the Inbox group. `ListGroupHeader` keeps `hue` for coloured sections.

### D4. A heading's project is implied

The project-grouped branch of `flatGroups` (Anytime, Assigned, Someday, a label's view) marks its rows `implied.project`, so `showProject` is false under them, as for Today and saved views grouped by project.

### D5. Completed: count pill and header search

The logbook's groups lose their `note` ("n done"), so the bar shows the count pill, read as "n completed tasks". `CompletedSearch` becomes a header `IconButton` with a `Popover` holding the field, beside the display button, marked while it holds text; the field is no longer in the quick add's slot.

### D6. Trash rows

The Trash keeps its own list (it mixes tasks, projects and notes, which `TaskRow` cannot draw) but takes the row's geometry and tokens: the 8 px inset, the mark in the 20 px checkbox slot, `row-pad`, `row-hover`, `row-selected`, the title and one muted line, no divider or card. Restore and Delete permanently are an `ActionMenu` at the row's end (`hover-reveal`: shown on hover or focus, always on touch), with their keys. Empty Trash is a `MenuItem` of the header's overflow. The inline confirmation is unchanged.

### D7. Week heads and blocks

`DayHeader` shows the capacity line only in the Day view (`!showName`); `WeekAgenda` drops it (and its now unused `prefs`, `tasks` and `meetings` props). A task block clamps its title to the lines its height holds (16 px each, after the time line from 30 px). A slot's name no longer shrinks before its count; the count truncates instead.

### D8. Plan title

From today: "Next n days". Anchored elsewhere: the date range alone. The grid shows each day, so the title no longer repeats the range.

## Interface budget

Nothing is added: no chrome row (Completed loses its search row, so its first group follows the header), no task property, no sidebar destination, no scroll region, no shortcut. The Trash's row menu reuses the existing `r` and Delete keys.

## Data model

None. No op, field or API change; everything is presentation computed on the device, the same offline.

## Risks / Trade-offs

- [Timed and untimed titles start at two positions in a list with times] → the untimed edge is the one every list and every bar shares; the timed edge is one column further, the same for every timed row.
- [Inbox rows lose "how long ago"] → History keeps it, and Process the Inbox shows the task.
- [Dependencies, image size, memory] → none added.
