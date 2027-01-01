# Proposal: Calendar day axis follows "My day starts at"

## Why
Users who set **My day starts at** (`user_prefs.day_start`) past midnight still see Day and Week calendar columns starting at `00:00`, Grid ends capped at `24:00`, late-night task blocks clipped at `23:59`, and Re-plan / sidebar Schedule treating early-morning items as a separate day. Stored dates and times must stay unchanged so the server, agent tools, and other clients stay aligned.

## What Changes
- Rotate Day and Week calendar columns at read time via `web/src/lib/dayAxis.ts` (`blocks`, `timeBlocks`, `events`, `slots`, `projected`, frame bands, drag/resize/drop, and `+1` gutter marks).
- Fix `itemDateForVisual` to use visual column position so blocks crossing `day_start` keep the right owning date on each column.
- Extend `GridPrefs.endHour` (`MAX_END_HOUR = 30`) and the **Grid ends** dropdown up to `24 + floor(day_start / 60)`, labelling post-midnight hours `HH:00 (+1)`.
- Clamp assistant working-day requests (`assistantSkills.workday()` and `assistantBlockData.useFreeTime()`) to `24` so the server never rejects night-owl settings with HTTP 400.
- Show true end times with `(+1)` on task blocks and drag ghosts running past `24:00`.
- Align Re-plan and the sidebar **Schedule** (filtering already-finished early-morning items past midnight) to the same logical day.
- Leave Today, Upcoming, Overdue, briefing, and date pickers unchanged on stored dates.
