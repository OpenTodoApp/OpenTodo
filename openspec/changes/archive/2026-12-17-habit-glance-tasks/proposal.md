# Proposal: Today glance counts tasks, not habit records

## Why

The phone Today glance ring (`doneToday` in `TodayGlance.tsx`) counts every row with `completed_at` today and `skipped: false` — including habit occurrence records. A habit check-in (or a slip, which is also a completed record) inflates the numerator, and because the denominator is `done + open`, it inflates the total too. Meanwhile the Done today group explicitly excludes habit records, and habits have their own Habits count. Three counters disagree; a slip even reads as "done."

## What changes

- `doneToday()` excludes occurrence records (`series_id` set). The glance ring counts only plain task completions today against open tasks due today.
- The day-close check (`useDayClosed`) shares the counter, so habits alone no longer close the day.
- No schema, sync, native-shell, Statistics, or Completed-widget change: those surfaces keep counting habit completions as before.

## Out of scope

- Showing habit check-ins in the Done today group.
- The Today strip's dynamic denominator (due-or-kept).
- Any change to habit check-in/slip logging itself.

## Roadmap

No new ROADMAP.md item; this aligns the glance ring within the Habits/Today area.
