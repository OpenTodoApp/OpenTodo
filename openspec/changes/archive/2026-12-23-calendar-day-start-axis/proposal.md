# Align Calendar, Grid ends, Re-plan, and Sidebar Schedule with My day starts at

## Why

When a user sets **Settings → Date and time → My day starts at** past midnight (for example `05:00` for someone who goes to sleep around `03:00`), `Today` already treats the clock before `05:00` as the previous logical day, but several time-based surfaces still cut the day at `00:00`:

- Day and Week calendar columns still run `00:00`–`24:00`, splitting a late-night task or event onto the next day's column and clipping blocks that cross midnight at `23:59`.
- **Grid ends** stops at `24:00`, so **Re-plan** cannot place missed blocks between midnight and `My day starts at`, and Re-plan mixes calendar-day tasks with logical-day tasks (for example treating yesterday's `01:30` task differently from yesterday's `22:00` task).
- The sidebar **Schedule** stops at midnight and hides post-midnight tasks and events.

Maintainers agreed in the issue to accept a pull request starting from this OpenSpec change.

## What Changes

- **Calendar day axis:** Day and Week columns start at `My day starts at` (`user_prefs.day_start`) and end at `My day starts at` the following calendar day. Hours from `00:00` onward carry a `+1` mark in the hour gutter. Blocks starting before midnight extend past `24:00` up to `day_start (+1)`. Drag, resize, drop, frame bands, and drag ghosts convert between visual rows and real wall dates/times.
- **Grid ends past 24:00:** **Settings → Calendar → Grid ends** allows whole hours up to `24 + floor(day_start / 60)` (at most `30`, shown as `06:00 (+1)`). On the default `00:00` setting it stays capped at `24:00`.
- **Re-plan logical day:** Re-plan reads open timed blocks for the logical day (`[today >= day_start]` plus `[tomorrow < day_start]` shifted past `24:00`), treats next-day tasks and busy events inside a post-midnight `Grid ends` horizon as obstacles, labels post-midnight times with `(+1)`, draws ghosts on the rotated column, and writes real calendar dates and `HH:MM` times on Apply.
- **Sidebar Schedule:** When `day_start > 0`, the sidebar Schedule includes the next calendar day's timed tasks and events starting before `day_start` with a `+1` mark, and excludes current-day items that ended at or before `day_start`.
- **Default unchanged:** When `My day starts at` is `00:00` (the default), every screen behaves exactly as before.
- **Stored data unchanged:** Stored due dates, due times, instants, reminders, and the op log are not modified.

## Scope

- **In:** Web app Day/Week calendar axis, `Grid ends` preference limit and settings control, `Re-plan` logical-day selection/packing/preview/Apply conversion, and sidebar `Schedule` post-midnight window.
- **Out:**
  - Lists, due chips, briefing, and date pickers (`Today`, `Upcoming`, `Overdue`, `describeDue`, `briefing.ts`, `bulk.ts`, `WhenControl.tsx`, `dayParts.ts`) — kept on stored dates so web lists stay consistent with the server, agent tools, and other clients (separate OpenSpec change if wanted later).
  - Raising `user_prefs.day_start` above `06:00` (stays `00:00`–`06:00` per `date-time-preferences`).
  - Changing stored dates, times, instants, op log format, sync protocol, REST API, MCP tools, or server-side digest rollups.
  - Changing Re-plan's ghost styling or adding new screens, routes, or keyboard shortcuts.
  - Native mobile calendar grids (separate follow-up if needed).

ROADMAP.md: none (bug fix aligning existing `date-time-preferences`, `time-blocking`, and `replan-the-day` behaviour with `My day starts at`). No new op field, route, environment variable, or dependency.

## Capabilities

### Modified Capabilities

- `time-blocking`: Day axis rotation from `My day starts at` with `+1` marks, `Grid ends` past `24:00`, and `Re-plan` logical-day window.
- `app-shell`: Sidebar Schedule post-midnight window with `+1` marks.
