# Design

## Context

Day and Week share one hour grid (`CalendarView`, `DayColumn`). Below 640 px the Week is an agenda whose rows have a completion circle, or, with the device's `phoneWeekGrid` choice, a grid of three days. Blocks in the grid have no circle. Events, tasks, slots and projected occurrences of a day all come from `lib/calendarDays`.

## The drawings

`Proposals/calendar-timeline` in the workbench, `make proposal-shots NAME=calendar-timeline`:

| Story | Shows |
| --- | --- |
| A: Line, day / 3 days / week | The line at each range |
| B: Grid, 3 days / week | The hour grid with a circle in each task's block |
| Widget A, Widget B | The iPhone widget, a separate change |

**Proposed: A for Day, B for 3 days and Week.** The maintainer has not chosen yet; nothing is built before that.

| | A: Line | B: Grid |
| --- | --- | --- |
| Day | Length, free time and circles read at a glance; empty hours take no room | Close to today's Day |
| 3 days, 390 px | Titles are cut off beside the capsules | Titles mostly fit, with circles |
| Week, 1280 px | Reads, but loses the grid's drag and capacity | Reads, keeps both |
| Week, 390 px | Icons only | Short titles, no circles |

Neither works for a week at 390 px, so the phone's Week stays the agenda it is today, circles included. The two drawings of it are there for comparison.

## Decisions

### D1: The line is a look of Day, not a sixth destination

"Time grid" in Day's menu, a checked item, switches between the line (off) and the grid (on). The label already exists, for the phone's Week. Until the person chooses, a device shows the line below 640 px and the grid from there, so desktop is unchanged.

*Rejected:* a separate mode (two entries for one day); the line as the only Day (it would take away drag, resize and zoom); the name "Timeline" (a project layout has it).

### D2: Planning shows the grid

The line squeezes empty hours, so a position on it is not a time. Placing with `s`, tapping to place, an open planning list and a re-plan preview show the hour grid in Day while they last, and the line returns after. The stored choice does not change. The keys that move or resize a selected task by 15 minutes work on the line, because they do not need a position.

*Rejected:* dragging on the line to reorder; it would have to guess times.

### D3: What the line draws

Tasks without a time, all-day events, spans and deadlines come first, as the grid's all-day strip and lane do, with the same fold on a touch screen. Then timed items by start: a capsule in the item's hue (Colour by applies), its title, its times and length, and a circle for a task. Height follows length between a minimum of one touch target and a maximum of about two hours, so a long event does not push the day off the screen. A gap of 30 minutes or more is dashed and says how long is free. Now sits in the gap or on the item it falls in.

Items that overlap follow each other in start order without a gap, with the overlap marker the grid uses. A slot is one item with its name and count, opening its checklist. A projected occurrence has no circle.

The strip of the week above the line in the drawing repeats Previous and Next and adds a row of chrome. It is **left out** of the build: the phone has two rows already, the most the interface budget allows. A horizontal swipe moves a day.

### D4: 3 days is a mode

`/3days[/YYYY-MM-DD]`, `g` then `3`, the range switch between Day and Week, the palette, and the remembered mode. It starts on the anchor day, and Previous, Next and a swipe move three days, as the phone's three-day grid does now. The phone Week's "Time grid" item goes: it was the only way to three days and is now a mode. On upgrade, a device with that choice on and Week remembered opens 3 days.

*Rejected:* a "days shown" number in Week (hidden, and the reason few find it today); using Plan, which shows several days as columns without hours.

### D5: The circle in a block

The circle is drawn at the start of a block at least 96 px wide, so in every column of 3 days at 390 px and of Week from about 768 px. A narrower block keeps its room for the title, and is completed with `c` or from the opened task as before. The circle's hit area stays inside its block. A press on the circle never selects, drags or opens. It calls `completeWithUndo`, like the agenda.

### D6: Open pull requests on the same code

[#3462](https://github.com/OpenTodoApp/OpenTodo/pull/3462) and [#3469](https://github.com/OpenTodoApp/OpenTodo/pull/3469) make a column run from "My day starts at" past midnight. This change modifies none of the requirements they do. Whichever merges second rebases; the line lists the same day as the column does.

## Data model impact

None: no op field, table or route. Two device preferences change, neither synced: `dayGrid` (absent: by width) is added and `phoneWeekGrid` is read once, then dropped.

## Interface budget (`docs/interface-guide.md`)

- Chrome above the first item: two rows on a phone, as today (D3).
- Scroll regions: the line scrolls in the page's own scroller, one region.
- Sidebar destinations and visible task properties: unchanged.
- Shortcuts: `g 3` is free and is registered in `lib/shortcuts.ts`.
- Range switch: six entries from 768 px. It has to fit at 768 px in the longest locale, else it uses the phone's menu there.
- Patterns: the header, range switch, completion circle, hue and overlap marker are the existing ones. The line is a new pattern, added to `docs/design-patterns.md`, with the choice in `docs/design-decisions.md`.

## Size and memory

No dependency; the image and the server's memory do not change. First load has about 0.3 KB of its 599 KB budget left, so the line loads with the lazy Calendar chunk and only the route, mode and shortcut reach the entry.

## Risks

- **Two looks of Day.** The width default means a person's phone and laptop differ. The Week does this already (agenda and grid).
- **Accidental ticks while dragging.** The circle is outside the drag surface, and Undo is offered.
