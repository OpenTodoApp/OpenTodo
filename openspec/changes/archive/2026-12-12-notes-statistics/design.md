# Design

## D1. One grid, two counts

`heatmapOf` builds its 53 weeks from a count per day. The grid and its quartile shades move into `heatGrid(today, weekStart, countOf)`; the tasks' panel passes completions per day, the notes' panel notes written per day. Same shades, same columns, same row labels.

## D2. What a note's day is

A note counts on the logical day (the user's day start) of its `created_at`. Notes carry no author, so only notes that are surely the user's count: personal notes and notes in a project that is not shared (the same `sharedIds` the task panels use). A note with neither title nor text (an opened, untouched daily note) does not count.

## D3. The panel

"A year of notes" sits right under "A year of done tasks", full width. Its summary is "{n} notes written in the last 53 weeks; busiest day {date} with {n}." It has no streak (the plan says no scores and no streaks), no selection (a day's notes are one click away in the Stream) and the same table fallback (Show as table). Hidden when Notes is off or when the 53 weeks hold no note.

## D4. Reading the notes

`StatsView` reads `useNoteRows()` (already a shared snapshot of the workspace's notes) and passes it to `StatsContent` only where the Notes feature is on. The view's chunk is lazy, so the first load does not change.
