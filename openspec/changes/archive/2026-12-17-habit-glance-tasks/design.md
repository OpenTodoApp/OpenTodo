# Design: Today glance counts tasks

## Decisions

### D1: Filter in `doneToday`, the single counter behind the ring and day-close
- `doneToday(all, today)` is used by `glanceOf` (ring) and `PhoneList`'s `useDayClosed`. Filtering `series_id` there fixes both consistently: habits alone no longer close the day.
- **Rejected alternative:** filter only in `glanceOf`. That would leave day-close counting habit records, keeping two definitions of "done today" on one screen.
- **Rejected alternative:** count habit check-ins everywhere (ring + Done group). That duplicates the Habits card and forces reopen=uncheck semantics into a task list.

### D2: Scope is the glance only
- Statistics, the Completed widget, Close the Day, and the briefing keep counting habit completions as before; they are not the Today glance.

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
