## Decisions

- **D1 Source.** The occurrence records of the series' lineage (`lineageRows`, read by index), those with `completed_at`, not `skipped` and not deleted. A record reopened loses `completed_at` and leaves the list; the list is a live query, so a completion synced from another device appears at once.
- **D2 The day.** `logicalDay(completed_at, day start)`: the day the person was living in when they completed it, as the Completed view groups it. Written with the long date style of the date settings.
- **D3 Where.** Below the subtasks in the panel and on the page, only on a live series that is not a habit, and only when it has a completion. A heading with the count and one line per day; no icons, no helper text.

## Interface budget

No chrome above a list and no new task property: a section that appears only on a repeating task with completions, after the subtasks, in the scroll region the panel already has. No shortcut.

## Data model

None.

## Size

A few hundred bytes in the task panel's lazy chunk; nothing in the entry bundle.
