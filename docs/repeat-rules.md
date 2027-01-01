---
title: Repeat rules
summary: Every rule you can type into Repeat, the after-completion and end options, and what completing, skipping or splitting off one occurrence does.
audience: user
section: Guides
specs: [recurring-tasks]
screens: []
order: 51
---
# Repeat rules

<picture><source srcset="images/repeat-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/repeat-light.webp" alt="The When editor on its Repeat tab: one-click rules, the rule every monday with its next three dates, the Skip and This occurrence only buttons, and Track as a habit."></picture>

A repeat rule is chosen under **Repeat** → **Custom…**, by tapping the words of its sentence, or typed after **Type a rule instead**, as described in [Recurring tasks and reminders](recurring-and-reminders.md#make-a-task-repeat). Both write the same rule. This page lists the rules and explains what happens to each occurrence.

## Rules you can write

| Rule | Repeats |
| --- | --- |
| `every day`, `every 3 days` | daily, or every few days |
| `every weekday` | Monday to Friday |
| `every week`, `every 2 weeks` | weekly or fortnightly |
| `every monday`, `every mon, wed, fri` | on those weekdays |
| `every 2 weeks on saturday` | every other Saturday (stored as `every 2 weeks` when the task is due on a Saturday) |
| `every month`, `every 15th`, `every 1st, 15th` | monthly, on the same day or on fixed days |
| `every last day`, `every last friday` | at the end of the month |
| `every 2nd tuesday` | the second Tuesday of each month |
| `every first weekday`, `every last weekday` | the first or last Monday to Friday of each month |
| `every 6 months on the last weekday`, `every 6 months on the last day` | the same, every few months |
| `every year` | once a year on the same date |
| `every year on the first thursday in january`, `every 3 months on the first sunday` | the same weekday once a year (January when no month is named) or every few months |

Two extras work with any of these:

- **After completion:** `every 2 weeks after completion` counts from the day you actually finish, not from the due date. Good for things like "change the water filter". Under a rule like `every 2 weeks`, the checkbox **Count from the day it's completed** does the same without typing.
- **An end:** add `until 2026-12-31` or `for 10 times` to stop the series.

Rules are stored in English, whichever language you typed them in. Every detail is in the [recurring task rules](recurrence.md) reference.

## Complete, skip or split off one occurrence

When you complete a repeating task, that occurrence is recorded in **Completed**, and the task moves to its next date. If it was overdue, it jumps to the next date from today, so missed occurrences don't pile up. The message that confirms it names the next date, for example “Bins out” completed. Next: 4 Jan.

Rescheduling an overdue task that repeats on calendar dates, from **Schedule** or the phone's date sheet, moves only that late occurrence: the next ones keep their dates.

The task's panel lists the days you completed it under **Completed**, newest first: the last five, and **Show all** for the rest. Skipped occurrences are not in it.

The buttons under the rule handle the exceptions:

- **Skip** (<kbd>Shift</kbd>+<kbd>K</kbd>, or **Skip this occurrence** in the row's menu) moves to the next date without recording a completion. Use it when this week's run is cancelled.
- **This occurrence only** (<kbd>Shift</kbd>+<kbd>O</kbd>) splits the current occurrence off as a normal task you can change freely, while the series moves on. Use it when this week's meeting is on Thursday instead.

Changing the title, notes, project, priority, labels or time of a repeating task changes the whole series.

Reminders on a repeating task carry over to each occurrence; see [Task reminders](task-reminders.md).
