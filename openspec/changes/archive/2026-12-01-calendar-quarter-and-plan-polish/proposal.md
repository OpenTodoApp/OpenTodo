# Proposal

## Why

The owner's feedback on the Calendar (issue <https://github.com/OpenTodoApp/OpenTodo/issues/2401>):

- **Quarter** looks unfinished. It reuses the Year's compact month (24 px cells, single-letter weekdays, a 4 px density bar), so at 1280 px the three months fill about a quarter of the page and leave the rest empty. The months don't read as blocks, and the days show nothing that looks like Month, where tasks are coloured chips.
- **Plan** is liked, coloured bar included, but the columns are cramped (4 px padding and gaps), and nothing on screen says what the bar means. Its three segments (task estimates, calendar-event minutes, repeating occurrences) look nothing like the rows they count. The only explanation is a tooltip on the figure, which keyboard users never get. Empty days print `0m / 8h`, and on an over-capacity day the segments cover up the red track that was meant to warn.

## What Changes

- **Quarter: three Month-shaped blocks that fill the page.** Each month is a bordered grid in Month's style, with short weekday names, hairline borders, the day number at the top start and today in Month's filled accent circle. Days outside the month are left empty and sunken. The weeks stretch to the page's height (at least 56 px each), and the three months share a week count so they line up. A day shows its first three planned things as small marks in their Colour by hue (solid for a task, dashed for a repeating occurrence), with their titles where the cell is wide enough, then `+N`. Quarter gets Month's Colour by menu. The over-capacity dot, the event ring, the day tip, the keyboard grid, the drill-down and the phone's one-target-per-month stay as they are. Year keeps its density grid.
- **Plan: more air, and a bar that explains itself.** Cells get 8 px padding and gaps. The date and the day's total share one line, and the total is left out when nothing is planned. Each bar segment is drawn like the rows it counts: tasks in solid accent, calendar events hatched in the calendar's hue, repeating occurrences dashed. When a day is over capacity, the bar rescales and a danger notch marks where the day ends. Hovering the bar or the total, or focusing a day with the keyboard, opens a legend: one line per segment with its swatch, then the tasks without an estimate and those hidden by the filter. The phone agenda puts the total on the day's heading line.

Not **BREAKING**: no op-schema field, no API route, no new environment variable, no dependency, no new translatable message.

## Out of scope

- The page header and the range switch (the page-layout workstream) and the task rows (the task-list workstream). Plan's rows and Month's chips are unchanged.
- The Year view's grid and its density steps.
- Editing, dragging or capacity figures in Quarter: it stays read-only.
- How capacity is calculated (`planLoad`, `yearCounts`' counts and minutes).

## Roadmap

A polish pass on the shipped `quarter-view` and `planner-view` capabilities (ROADMAP.md milestone 0.19 "Series and time", calendar range). It adds no ROADMAP.md row and is tracked by issue #2401.

## Capabilities

- Modified: `quarter-view` (the month blocks and their marks), `planner-view` (the capacity bar and its legend).
