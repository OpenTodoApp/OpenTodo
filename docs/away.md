---
title: Away
summary: Going on holiday, or ill for a few days? One action skips your repeating tasks for those days, keeps your habit streaks and pauses reminders.
audience: user
section: Guides
specs: [away-periods]
screens: []
order: 52
---
# Away

<picture><source srcset="images/away-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/away-light.webp" alt="The Away dialog: from today to six days later, Everything chosen, Pause reminders on, and the line Skips 21 occurrences of 3 repeating tasks above Set away."></picture>

Tell OpenTodo you are away and your repeating tasks skip those days, as if you had skipped each one yourself. Habit streaks survive, nothing piles up as overdue, and reminders stay quiet until you are back.

## Set an away period

Open Today's menu (**⋯**) and choose **Away…**, or type *away* in the command palette.

- **From** and **To**: the first and last day, both included, at most 90 days. The days can be in the past: set Away after a few ill days and the overdue occurrences of those days are skipped.
- **Everything** covers every repeating task of your own. **Only** covers the ones in the projects, labels or workspaces you choose; a workspace includes its tasks without a project. Your time away never moves someone else's work: a task assigned to someone else is never covered, and one in a shared project only when you choose that project under **Only**.
- **Pause reminders** (on by default) holds every reminder and the email digest while the period lasts.

Before anything changes, the dialog says what it will do, for example *Skips 23 occurrences of 6 repeating tasks*. **Show details** lists each of those repeating tasks, with how many of its occurrences are skipped and when it is due afterwards, so you can check anything you would rather keep before you choose. Choose **Set away**. **Undo** in the message that follows puts every occurrence back.

It works offline; your other devices catch up when they sync.

## What it does

Each occurrence in the period is skipped, exactly like [Skip this occurrence](recurrence.md#one-occurrence-alone):

- A task that is due in the period moves on to its next date after it.
- A habit's skipped days count as kept for its [streak](habits.md), and never as done. For a habit with a weekly or monthly target, a week or month you were away for and did not meet is left out of its streak.
- A task that repeats *after completion* and is due in the period moves to the day after it.
- Tasks that do not repeat keep their dates.
- In a shared project where you are a viewer, nothing changes.

Setting the same period again skips nothing more. Setting a new period replaces the old one.

## While you are away

Today's title reads *Away until Friday*. With reminders paused, no reminder arrives on any device or channel, and no digest is sent. Reminders held this way are dropped, not delivered later; each one is still listed on its task. From the day after the period, everything goes out as usual. A calendar app that syncs your tasks over [CalDAV](caldav.md) keeps its own alarms: turn them off there while you are away.

To come back early, choose **End now** in Today's menu. The period ends on every device; the days already skipped stay skipped.

## From a script

`ot away 2026-11-24 2026-11-30` sets a period, with `--project`, `--label` or `--workspace` to narrow it and `--keep-reminders` to leave reminders on. `ot away --end` ends it. Scripts use `POST` and `DELETE /api/v1/away` ([API](api.md#away)). A period set this way has no Undo; `ot away --end` keeps the skips.
