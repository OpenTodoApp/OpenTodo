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

<picture><source srcset="images/stats-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/stats-light.webp" alt="The Statistics dashboard for this week: the period chooser from Today to Last week, four tiles (done, on time, streak, tracked) with their change against last week, a line chart of completed and created tasks, time per project as bars, and a year of done tasks as a grid of shaded days."></picture>

## Statistics

Open **Statistics** under More, or press <kbd>g</kbd> <kbd>Shift+S</kbd>. Choose today, this week, this month, this quarter, this year or last week with the arrow keys (on narrow screens, tap the period). Weeks start on your [first day of the week](dates-and-times.md), and days begin at your [day start](dates-and-times.md#when-a-day-ends): with 04:00, a task completed at 01:30 counts for the day before. A period to date is compared with the same days of the previous one: on 10 October, 1–10 October against 1–10 September; today against yesterday.

The four tiles:

- **Done**: tasks and subtasks completed. Each day of a recurring task counts once; a skipped habit day never counts.
- **On time**: of the completions whose task had a due date, the share done on or before that day.
- **Streak**: days in a row with a completion, up to today or yesterday, and your best run in the last 53 weeks.
- **Tracked**: your own [time entries](time-tracking.md) that started in the period, against the estimates of their tasks.

### Time entries

Under the tiles, the entries the Tracked tile counts, newest first: task, start and end, duration and note. A running one counts up. Select an entry to open its task's **Time** tab and [correct it](time-tracking.md#the-time-tab); Back returns here. **Show more** lists more. Today's header links here from its tracked total.

### Panels

- **Am I keeping up?** Completed and created as two lines, per day, week or month; for today, one sentence.
- **Where does my time go?** Tracked time per project, the top five then "other", or completions per project when nothing was tracked.
- **A year of done tasks**: the last 53 weeks, shaded by how much you completed, whatever the period.
- **When do I get things done?** Completions by weekday and hour, the hours starting at your day start.
- **How good are my estimates?** How many times their estimate tracked tasks take, and the projects or labels furthest from it.
- **What keeps slipping?** Open tasks whose due date was moved later or removed three times or more in 90 days, from this device's history.

Every chart has **Show as table**, and the arrow keys move through its values.

**Export time entries** in the menu beside the period downloads the period's entries as a CSV made on this device, like the [server's CSV](time-tracking.md#export); in a shared project it also holds other members' entries.

In a shared project a completed task counts for whoever completed it; older tasks count for their assignee, or for you when unassigned. Tasks in the Trash and the start guide's sample tasks are left out.

Statistics are computed on this device: nothing is sent or stored, they work offline, and synced devices agree. The [Loop home](method/overview.md)'s Loop pulse uses the same definitions.

## Weekly digest by email

In **Settings → Notifications → Weekly digest**, turn on an email for your review day: last week's numbers, what is still open, what is due in the next seven days, projects without a next action, when you last reviewed, and a link to the review. What counts as without a next action is in [Places](method/places.md#projects-without-a-next-action). Pick the day and hour; your time zone and language come from the browser and are shown on the card.

The digest uses the same definitions as Statistics, your day start included. It needs [outgoing email](self-hosting/outgoing-email.md) set up by the server owner, contains task names, and is not available with end-to-end encryption: turning encryption on switches it off. A failed send is retried for six hours.
