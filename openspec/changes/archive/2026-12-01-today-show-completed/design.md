# Design

## Context

Three places show completed tasks today:

- **Project pages:** "Show completed tasks", a check item in the project menu, a device preference per project (`saveShowCompleted`, IndexedDB meta). The list ends with a folded Completed group, newest first.
- **Saved views:** "Completed tasks: Hide / Show" in Display options, stored on the view; matches are listed with the open ones.
- **Today:** the Done today group (`today-closed-list` D6): folded, at the end, newest first, its count on the heading. It reads the synced `user_prefs.today_done` (`shown`, `hidden`, empty reads as the mode's default) and is switched in Settings or, in the method modes or with a limit, in Today's menu.

Upcoming, the Inbox and label pages have no completed option.

## Decisions

### D1. Today's Completed tasks is the Done today preference

Today's display options gain `showCompleted`, read from and written to `today_done` (`shown` / `hidden`), so the panel's existing Completed tasks row appears on Today with no new component. An empty or unknown value reads as the mode's default, exactly as `doneTodayShown` reads it, so nothing changes for anyone until they choose.

Rejected: a device preference keyed like a project's (`completed:today`). Today already has a synced preference for the same group; a second one would make two switches disagree. The built-in views' options are all synced personal preferences (`builtin-view-options`), and this one joins them.

### D2. Reset

Reset writes `""` to `today_done` with Today's other fields, so Completed tasks goes back to the mode's default. Because that default depends on the mode, `isDefaultDisplay` leaves the option out; Reset is offered while Completed tasks reads differently from the mode's default (`doneTodayChanged`), as it is while Today keeps a day order. A stored value equal to the default (an upgrader who once used the old menu item or the Settings switch) shows no Reset, so Reset never clears a Settings choice the panel does not show as changed.

### D3. Which completed tasks Today shows

Every task the user can see whose completion falls in the logical today (the day start applies), not deleted and not a skipped occurrence, newest first. A recurring task is listed by its completed occurrence record (the series has moved to its next date and is not in Today). While Habits is on, a habit's occurrence stays in the strip instead.

This is the rule Done today already had; this change states it and tests it. Rejected: only tasks that were due, scheduled or overdue today. "What I finished today" includes an undated task ticked from a project, and the narrower rule would disagree with the Completed view's Today, Close the day's done count and the phone's Done today card.

### D4. Placement and counts

Placement follows the project page: one folded group at the end, newest first, rows ticked and muted, the circle reopens. Completed tasks count nowhere: not in the sidebar's Today count, the icon badge, the Today limit, Select all, or Close the day's carry-over (which lists open tasks only). Close the day's done count is Statistics' count and does not depend on the option.

### D5. One switch

"Show done today" / "Hide done today" leaves Today's menu; "Limit Today…" stays there in the method modes or with a limit. The Settings switch under Today limit stays, for every mode.

## Interface budget

No new chrome: one row in a panel that already exists, no row above the list, no new task property, no sidebar destination, no scroll region, no shortcut. Today's menu loses one item.

## Data model

None. `user_prefs.today_done` already exists in the op schema and the export. No server change, no dependency, no change to image size or memory.

## Risks

- Method-mode users who used the menu item find the switch in Display options; the docs say where.
