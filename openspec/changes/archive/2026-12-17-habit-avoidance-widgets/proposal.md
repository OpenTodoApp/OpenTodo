# Proposal: Avoidance habits in widgets

## Why

Avoidance habits anchor `due` at their first scheduled day and never advance it (logging a slip does not move the series). The native Today/Upcoming/Calendar/Project/Inbox widgets build their task lists from due dates, so an avoidance habit reads as an overdue task with a completion circle — the exact nagging the mode exists to avoid, and completing it from a widget would wrongly complete the series.

## What changes

- `widgetTasks` in `web/src/lib/shellPublish.ts` excludes tasks with `habit_mode: "avoid"`, so avoidance habits appear in no widget (Today, Upcoming, Calendar, Project, Inbox) and in no widget count, locked or unlocked.
- Build habits are unchanged and still appear in widgets as before.
- No schema, sync, or native-shell changes: the shells render only what the web app publishes, so filtering at publish time fixes Android and iOS widgets together.

## Out of scope

- Showing avoidance habits in widgets as strip cards (they remain available in the Habits screen, Today strip, and habit pages).
- Any change to the web Today task list (habits already show as cards, not rows, per habits-home D3).

## Roadmap

No new ROADMAP.md item; this completes the avoidance-habit behavior from `habit-avoidance`.
