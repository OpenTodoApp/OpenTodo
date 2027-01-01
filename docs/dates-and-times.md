---
title: Dates and times
summary: How do dates and times work, every way to type or pick them, and fixing a time to a time zone for something that happens at one moment worldwide.
audience: user
section: Guides
specs: [task-management]
screens: []
order: 12
---
# Dates and times

<picture><source srcset="images/time-zone-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/time-zone-light.webp" alt="The time zone popover of a do time: the floating and fixed modes explained, Fix to my zone, and a search for another time zone."></picture>

The **do date** (**Do on**) is when you plan to do a task; the [deadline](deadlines-and-start-dates.md) is when it must be done. A do date is just a calendar day, and a time is the time on the clock where you are. A task to do Tuesday at 09:00 shows Tuesday at 09:00 on every device when you travel.

## Type or pick a date and time

Click the date on a task's **When** line. Type in the field, which previews what it understood ("→ Fri 23 Oct 15:00"), choose **Today**, **Tomorrow**, **This weekend** or **Next week**, or pick a day in the calendar. Under it, **Any time**, **Evening** or **Time** says when on that day ([more](day-parts.md#when-on-that-day)); **Time** suggests 09:00, 13:00 and 18:00. Formats follow **Settings → Account → Language and region → Date and time**:

- **Date:** a date in your format (`14/10` or `10/14`, with or without a year), an ISO date (`2026-10-14`), or a word: `today`, `tomorrow`, a weekday such as `fri`, `next week` or `3 Nov`. A past date without a year means next year. <kbd>Enter</kbd> or leaving the field saves it; an impossible date (`31/02`) is refused.
- **Date and time:** `tomorrow 3pm` or `fri at 9` sets both; a time alone keeps the day.
- **Calendar:** weeks start on your first day of the week. Arrow keys move by day and week, <kbd>Page Up</kbd> and <kbd>Page Down</kbd> by month, <kbd>Home</kbd> and <kbd>End</kbd> to the week's edges, <kbd>Enter</kbd> picks the day.
- **Time:** `15`, `1530`, `15:30`, `3pm`, `3:30 pm` or `noon`, whichever clock you use. <kbd>↓</kbd> in the field lists times in 15-minute steps.

**Clear** at the bottom removes the do date.

## When a day ends

For the app, a new day begins at midnight. Working past midnight? Set **Settings → Account → Language and region → Date and time → My day starts at** to a time up to 06:00. With 04:00, at 01:30 on Thursday it is still Wednesday:

- **Today** keeps Wednesday's tasks; **Upcoming** puts Thursday as **Tomorrow**.
- **Day** and **Week** columns run `04:00`–`04:00 (+1)`; **Grid ends** and sidebar **Schedule** extend past midnight with `+1`.
- Completions count for Wednesday in **Completed**, [Statistics](statistics.md), and habits.
- `today`, `tomorrow`, and `overdue` in quick add and [filters](filters.md) mean the day you are living in.

At 04:00 the views move on. Stored dates stay calendar days; reminders and fixed-zone times fire at their real moment.

## Fix a time to a time zone

Once a do date has a time, the end of its time line says how the time is meant: **Floating** (the same clock time wherever you are) or a city such as **New York** (one moment worldwide). Choose it to:

- **Fix to my zone:** tie the time to your current time zone, for things that happen at a fixed moment. Press <kbd>z</kbd> with the panel open to do the same, and again to release it.
- **Fix to another time zone:** search any city or zone, for example a call at 15:00 in New York. The panel previews it before you choose **Fix to New York**. Your zone comes first, then recent ones.
- **Make floating:** release a fixed time to the clock time you currently see.

In the panel, a time fixed to another zone reads and is typed in that zone's clock, with yours beside it ("21:00 your time"). Lists and other devices show it converted to local time, with the original time and city as a hint. Without a time nothing about zones is shown: a do date alone always stays floating.
