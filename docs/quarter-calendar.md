---
title: The Quarter calendar and Plan spans
summary: See a whole calendar quarter at a glance, and choose how many days Plan shows, including 3 days and a custom length.
audience: user
section: Reference
specs: [quarter-view, planner-view]
screens: []
order: 62
---
# The Quarter calendar and Plan spans

The Calendar's range switch is **Day | Week | Month**; **Quarter** and **Plan** are in the **More actions** menu (on a phone, all five are in the view button). Quarter is three months at a glance, the furthest the calendar looks ahead. Switching to or from it keeps the date you are looking at, and the sidebar remembers the last mode on this device.

## See the quarter

**Quarter** (choose it in the **More actions** menu, or press <kbd>g</kbd> <kbd>q</kbd>) shows the three calendar months of the quarter holding that date: Q1 is January–March, Q2 April–June, Q3 July–September and Q4 October–December. The title is a translated `Q{n} {year}` (`T4` in French, Spanish, Italian and Portuguese). It reads local rows only and works offline.

- The three months sit side by side (stacked on a phone, opening at the current month), each shaped like the [Month](calendar-views.md#see-the-month), and they fill the page's height. A day shows its first three planned things as small bars in their [Colour by](calendar-add-and-colour.md) colour: solid for a task, dashed for an occurrence of a [repeating task](recurrence.md), then **+N** for the rest. On a wide enough screen the bars show their titles. A red dot marks a day over your day length and a small ring a day with [calendar events](other-calendars.md), counted the same way as the Month's planned total. Hover or focus a day to see its first titles.
- It is read-only. Choose a day to open it in Day, or a month's name to open it in Month. On a phone each month is one touch target opening Month.
- <kbd>[</kbd> and <kbd>]</kbd> step one quarter keeping the day, and <kbd>t</kbd> comes back to today. The three months are one keyboard grid: arrows for a day or a week, <kbd>Page Up</kbd> / <kbd>Page Down</kbd> for a month, <kbd>Home</kbd> / <kbd>End</kbd> for the month's edges, <kbd>Enter</kbd> for the day and <kbd>Esc</kbd> for the page header.
- The calendar's filter, **Colour by**, the [other calendars](other-calendars.md) toggle and **Show repeating occurrences** apply as in Month. In a project's Calendar layout only that project's tasks count.

## Choose a Plan span

**Plan** shows consecutive days as columns. Its page menu offers **3 days**, **7 days**, **14 days** (the default) and **21 days**, plus **Custom…** for any whole number of days from 2 to 90. A custom value is refused with a message until it is a whole number in that range; **Save** applies it, and the checked **Custom…** item then shows the current length. **Cancel** leaves the span alone.

The span lives in this device's grid preferences, like the day length and the grid hours; it is never synced, so another device signed into the same account keeps its own span. The page title, the columns, the projected occurrences and the week-based navigation all follow the chosen length. See [Plan the next days](calendar-views.md#plan-the-next-two-weeks) for what a column shows.

## Read the Plan's bar

Each part of a day's bar looks like the rows it counts: solid for task estimates, hatched for busy [meetings](other-calendars.md), lighter for [repeating tasks](recurrence.md). The bar's full length is your day length, ended by a small tick, and the day's total sits beside its date. Past the day length the total turns red and the tick, red too, marks where the day ends. Hover the bar, or rest on a day with the arrow keys, to see each part's time, the tasks without an estimate and those the filter hides; <kbd>Esc</kbd> closes it.
