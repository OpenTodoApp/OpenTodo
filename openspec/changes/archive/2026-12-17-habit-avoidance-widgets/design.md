# Design: Avoidance habits in widgets

## Decisions

### D1: Filter in `widgetTasks`, not in the shells
- `web/src/lib/shellPublish.ts` `widgetTasks` is the single task set every widget builder (`shellWidget`, `shellUpcoming`, `shellCalendar`, `shellProjects`, `shellInbox`) starts from in `publishToday`.
- Filtering there fixes Android (Kotlin `WidgetModel`) and iOS (`TodayWidget`) together with no native or contract change, and keeps locked-account counts correct (filtered before counting).
- **Rejected alternative:** filtering in `shellWidget` only. That would leave avoidance habits in the Upcoming/Calendar/Project/Inbox widgets and in locked counts.

### D2: Exclude all avoidance habits, keep build habits
- An avoidance habit has no next occurrence to complete; its `due` is a first-day anchor. Any widget row for it would be a false overdue task with a completion circle that completes the series.
- Build habits keep their existing widget behavior (due advances on check-in).

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
