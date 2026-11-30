# Design

## D1. One rule for a closed day

`HeadedGroup` already draws a summarised day's closed bar: the faint first titles as the header's detail, the tighter bottom margin and `data-day-summary-bar`. A day group of Upcoming that holds tasks (a group with a `dropDay`: a date, or Today and its parts under Start with Today; and Today grouped by None, `day:all`, which takes no drop) now takes the same three whenever it is collapsed, whatever closed it. A day with only calendar events has no task to name, so it keeps its plain bar. The summary set from `useCalmUpcoming` still decides only which days start closed.

Rejected: showing titles on every collapsed date group in every list. Projects, labels and saved views group by date as one of many groupings, and their bars stay count-only so a collapsed group there reads like its section and project neighbours.

Rejected: a separate component for hand-closed days. Two renderings would drift; one condition keeps a closed day identical.

## Data model

None. Collapse state stays per device; nothing is written.

## Size

No dependency; a few lines in one component.

## Interface budget

No new chrome, row, property, scroll region or shortcut. A closed bar gains text in its existing detail slot, which the header already cuts with an ellipsis.
