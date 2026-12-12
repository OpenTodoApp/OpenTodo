---
title: Statistics and the weekly digest
summary: A dashboard of what you completed, when, and where your time went, all computed on your device, and an optional weekly digest by email on your review day.
audience: user
section: Guides
specs: [statistics, email-digest]
screens: [stats#statistics, settings/digest#weekly-digest-by-email]
order: 25
---
# Statistics and the weekly digest

<picture><source srcset="images/stats-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/stats-light.webp" alt="The Statistics dashboard for this week: the period chooser from Today to Last week, four tiles (done, on time, streak, tracked) with their change against last week and a small chart each, then cards in two columns: a line chart of completed and created tasks, time per project as bars, completions by weekday and hour, and a year of done tasks as a grid of shaded days."></picture>

## Statistics

Open **Statistics** under More, or press <kbd>g</kbd> <kbd>Shift+S</kbd>. Choose today, this week, month, quarter or year, or last week with the arrow keys (on narrow screens, tap the period). Weeks start on your [first day of the week](dates-and-times.md), and days begin at your [day start](dates-and-times.md#when-a-day-ends). A period to date is compared with the same days of the previous one: on 10 October, 1–10 October against 1–10 September.

The four tiles:

- **Done**: tasks and subtasks completed; each day of a recurring task counts once, a skipped habit day never.
- **On time**: of the completions with a due date, the share done on or before it.
- **Streak**: days in a row with a completion, up to today (or yesterday while today has none yet), and your best run in 53 weeks.
- **Tracked**: your own [time entries](time-tracking.md#entries-in-statistics) in the period, against the estimates of their tasks.

The panels:

- **Am I keeping up?** Completed and created as two lines, per day, week or month.
- **Where does my time go?** Tracked time per project (the top five, then "other"; Inbox for tasks without one), or completions when nothing was tracked. Switch to **Labels** once you used one; a task counts for each of its labels. A thin mark shows last period's value.
- **When do I get things done?** Completions by weekday and hour, from your day start.
- **How good are my estimates?** How many times their estimate tasks take, and the projects or labels furthest from it.
- **What keeps slipping?** Open tasks whose due date was moved later or removed three times or more in 90 days, from this device's history.
- **A year of done tasks**: the last 53 weeks, shaded by how much you completed.
- **A year of notes**: the same weeks, shaded by the notes you wrote outside shared projects.

Every chart has **Show as table**, and the arrow keys move through its values. An empty panel collapses to one line.

### The tasks behind a number

Select a day, bar or hour (click, tap, or <kbd>Enter</kbd>) to list its tasks under the chart. The **Done**, **On time** and **Tracked** tiles list the completions, the late ones, and the time per task. Select it again or press <kbd>Esc</kbd> to hide it.

**Export time entries** in the menu beside the period downloads a CSV of its entries, made on this device, with the columns of the [server's CSV](time-tracking.md#export).

In a shared project a completed task counts for whoever completed it; older tasks for their assignee, or for you when unassigned. The Trash and the start guide's samples are left out.

Statistics are computed on this device: nothing is sent or stored, they work offline, and synced devices agree.

## Weekly digest by email

In **Settings → Notifications → Weekly digest**, turn on an email for your review day: last week's numbers, what is still open, what is due in the next seven days, projects without a next action, when you last reviewed, and a link to the review. What counts as without a next action is in [Places](method/places.md#projects-without-a-next-action). Pick the day and hour; your time zone and language come from the browser and are shown on the card.

The digest uses the same definitions as Statistics, your day start included. It needs [outgoing email](self-hosting/outgoing-email.md) set up by the server owner, contains task names, and is not available with end-to-end encryption: turning encryption on switches it off. A failed send is retried for six hours.
