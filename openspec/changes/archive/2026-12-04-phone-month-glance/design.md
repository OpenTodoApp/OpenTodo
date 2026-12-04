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

The same things the count counted, in the day list's order: spans covering the day, then the tasks due, then the day's projected occurrences (dashed), as Quarter puts tasks before occurrences. Three marks, then `+N` for the rest. A mark is dimmed on a past day or for a completed task. The accessible name keeps the count of tasks and spans (unchanged), so the marks are decoration. Events stay a hatched mark, moved to the number row (as Quarter), which keeps the cell no taller than three bars and `+N`.

### D3. The chosen day: an accent ring on its number

The number's 24 px circle gets a 2 px accent outline, 1 px off it, when the day is the focused one; the cell tint goes. Today keeps its filled circle, so the two read as filled (today) and ringed (chosen), and today chosen is both. An outline, not a box-shadow ring, so the gap shows the cell's own background on an outside (sunken) day. The accent is a non-text mark against the surface at 3:1 or more in light and dark, as the accent's buttons and today's circle already are. `aria-selected` stays on the focused cell and `aria-current="date"` on today. Desktop Month had the same tint, so it changes the same way; the keyboard focus ring on the cell is unchanged.

## Data model

None: the marks read the rows Month already reads. No op, no field. Offline and convergence are unchanged: the marks are drawn from local rows, so two devices with the same synced rows draw the same marks.

## Interface budget

No chrome row, header action, scroller, task property or shortcut is added; a phone cell is at most about 69 px tall (three bars and `+N`) and the day list stays under the grid.

## Risks / Trade-offs

- A busy week's row is taller than an empty one on a phone. Accepted: the bars are the point.
- Dependencies, image size, memory: none.
