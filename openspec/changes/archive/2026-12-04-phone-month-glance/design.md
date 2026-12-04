# Design

## Context

- `MonthWeek` draws a cell. Below 640 px (`narrow`) it draws the day number, then a count of tasks and spans, then a hatched event mark; the chosen day's list is under the grid (`MonthDayList`).
- `QuarterCells` draws the Quarter's months. Each day has up to three marks (`ui-block ui-block--row ui-quarter-mark`, with `data-hue` from Colour by) and `+N`; in a cell under 3.5 rem the marks collapse to 6 px bars (`@container quarter-marks` in `index.css`), dashed for a projected occurrence, dimmed on past days.
- Both views read Colour by from `useCalendarChrome` (`chrome.color.hueOf`): project, or label, per the calendar's existing choice.
- The focused (chosen) day in Month is `bg-accent-soft/40` on the cell, at every width.

## Goals / Non-Goals

**Goals:**
- A phone Month day says what is on it, in colour, without text.
- The chosen day is obvious at a glance, light and dark, and never confused with today.

**Non-Goals:**
- Titles in a phone cell; a new setting; Quarter's or Year's look.

## Decisions

### D1. One mark component for Quarter and Month

`DayMarks` takes the day's marks (hue, projected, dimmed, title) and the rest, and draws Quarter's markup. `QuarterCells` uses it with no change in look; `MonthWeek` uses it below 640 px. The CSS class becomes `ui-day-mark` and the container `day-marks`, since it is no longer the Quarter's alone. A phone cell is about 50 px across at 390 px, under the 3.5 rem threshold, so the marks are bars; a wider narrow window (600 px) shows titles, as Quarter does.

### D2. What a phone cell marks

The same things the count counted, in the day list's order: spans covering the day, then the tasks due, as solid bars. Projected occurrences are left out: a daily repeat drew the same grey dashed bar in every cell, so nothing stood out (review of the first version); they stay in the day's list. Quarter keeps its dashed occurrence marks, which its own spec requires. The marks are inset 4 px so they start at the day number's edge. Three marks, then `+N` for the rest. A mark is dimmed on a past day or for a completed task. The accessible name keeps the count of tasks and spans (unchanged), so the marks are decoration. Events stay a hatched mark, moved to the number row (as Quarter), which keeps the cell no taller than three bars and `+N`.

### D3. The chosen day: a filled ink circle on its number

One pattern at every width, as in Apple Calendar: the focused day's number sits in a circle filled with the strong text tone, the number in the surface tone (`.ui-chosen-day`), the strongest mark of the grid. Today, when not focused, is its number in the accent text tone without a fill; today focused is the filled accent circle. A first version ringed the chosen number in the accent; the review found the ring read as the keyboard focus ring and as a second accent circle beside today, so no outline marks the chosen day. The strong text tone against the surface is a body-text pair, above 4.5:1 in light and dark. `aria-selected` stays on the focused cell and `aria-current="date"` on today. Desktop Month had the same faint tint, so it changes the same way.

## Data model

None: the marks read the rows Month already reads. No op, no field. Offline and convergence are unchanged: the marks are drawn from local rows, so two devices with the same synced rows draw the same marks.

## Interface budget

No chrome row, header action, scroller, task property or shortcut is added; a phone cell is at most about 69 px tall (three bars and `+N`) and the day list stays under the grid.

## Risks / Trade-offs

- A busy week's row is taller than an empty one on a phone. Accepted: the bars are the point.
- Dependencies, image size, memory: none.
