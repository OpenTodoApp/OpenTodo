---
title: Dates and times
summary: How due dates and times work, every way to type or pick them, and fixing a time to a time zone for something that happens at one moment worldwide.
audience: user
section: Guides
specs: [task-management]
screens: []
order: 12
---
# Dates and times

<picture><source srcset="images/time-zone-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/time-zone-light.webp" alt="The time zone popover of a due time: the floating and fixed modes explained, Fix to my zone, and a search for another time zone."></picture>

A due date is just a calendar day, and a time is the time on the clock where you are. A task due Tuesday at 09:00 shows Tuesday at 09:00 on every device, even when you travel.

## Type or pick a date and time

Click the date on a task's **When** line. Type in the field, which previews what it understood ("→ Fri 23 Oct 15:00"), choose **Today**, **Tomorrow**, **This weekend** or **Next week**, or pick a day in the calendar. Under it, **Any time**, **Evening** or **Time** says when on that day ([more](day-parts.md#when-on-that-day)); **Time** suggests 09:00, 13:00 and 18:00. Formats follow **Settings → Account → Language and region → Date and time**:

- **Date:** a date in your format (`14/10` or `10/14`, with or without a year), an ISO date (`2026-10-14`), or a word: `today`, `tomorrow`, a weekday such as `fri`, `next week` or `3 Nov`. A past date without a year means next year. <kbd>Enter</kbd> or leaving the field saves it; an impossible date (`31/02`) is refused.
- **Date and time:** `tomorrow 3pm` or `fri at 9` sets both; a time alone keeps the day.
- **Calendar:** weeks start on your first day of the week. Arrow keys move by day and week, <kbd>Page Up</kbd> and <kbd>Page Down</kbd> by month, <kbd>Home</kbd> and <kbd>End</kbd> to the week's edges, <kbd>Enter</kbd> picks the day.
- **Time:** `15`, `1530`, `15:30`, `3pm`, `3:30 pm` or `noon`, whichever clock you use. <kbd>↓</kbd> in the field lists times in 15-minute steps.

**Clear** at the bottom removes the due date.

## When a day ends

For the app, a day begins at midnight. If you work past midnight, set **Settings → Account → Language and region → Date and time → My day starts at** up to 06:00. At 04:00, 01:30 Thursday still counts as Wednesday:

- **Today** keeps Wednesday's tasks; **Upcoming** puts Thursday as **Tomorrow**.
- **Day**/**Week** columns run `04:00`–`04:00 (+1)`; **Grid ends** and sidebar **Schedule** extend past midnight with `+1`.
- Completions count for Wednesday in **Completed**, [Statistics](statistics.md), and habits.
- `today`, `tomorrow`, and `overdue` in quick add and [filters](filters.md) follow your current day.

At 04:00 views roll over automatically. Stored dates stay calendar days, and reminders/fixed-zone times fire at their real moment.

## Fix a time to a time zone

With a due time set, the end of its line shows **Floating** (same clock time anywhere) or a city like **New York** (one moment worldwide). Choose it to:

- **Fix to my zone:** tie to your current zone (or press <kbd>z</kbd>).
- **Fix to another time zone:** search any city; previews your local time first.
- **Make floating:** release back to your current clock time.

Fixed times show in that zone's clock with yours beside it ("21:00 your time"). Lists show local time with the original as a hint; date-only dues stay floating.
