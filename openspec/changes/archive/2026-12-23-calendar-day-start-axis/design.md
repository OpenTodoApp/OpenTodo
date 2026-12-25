## Context

`user_prefs.day_start` (whole hours `00:00`–`06:00`, default `00:00`) already defines a user's logical today across lists, counts, completions, and statistics (`date-time-preferences`). This change extends the same read-time interpretation to the Calendar grid, **Grid ends**, **Re-plan**, and the sidebar **Schedule** (lists, due chips, briefing, and date pickers stay on stored dates so the web app stays aligned with the server, agent tools, and other clients).

## Decisions

### D1. Pure coordinate transform (`web/src/lib/dayAxis.ts`) instead of shifting stored data

- **Decision:** Keep every stored `due.date`, `due.time`, instant, and op log entry in real wall calendar terms. Convert between wall coordinates and visual row offsets `[0, 1440)` at render/interaction time via `wallToVisual`, `visualToWall`, `itemDateForVisual`, `axisHourInfo`, and `rotateCalendarDays`.
- **Identity default:** When `axisStart <= 0`, every helper returns the input unchanged so default `00:00` accounts see zero behavioural change.
- **Cross-midnight continuation:** `rotateCalendarDays` pulls the next calendar day's items starting before `axisStart` onto visual `[DAY_MINUTES - axisStart, DAY_MINUTES)`, merging contiguous slices that split at midnight (`split`), and extends task blocks whose `blockFor` end was clamped to `24:00` up to `DAY_MINUTES + axisStart`.
- **Alternative rejected:** Shifting stored dates or times by `-day_start`. Rejected because reminders, fixed-zone times, calendar feeds, exports, and other clients expect real calendar dates and wall times.

### D2. Per-device `Grid ends` unlocked only up to `24 + floor(day_start / 60)`

- **Decision:** Raise `MAX_END_HOUR` in `web/src/lib/calendar.ts` from `24` to `30` (`24 + 6`, matching the `06:00` cap on `day_start`). In `CalendarSettings.tsx`, offer hours up to `Math.min(MAX_END_HOUR, Math.max(24 + dayStartHour, prefs.endHour))`, labelling hours above `24` as `HH:00 (+1)`. No new translated string is added so all community catalogs remain at 100%.
- **Alternative rejected:** Always offering up to `30` even when `day_start` is `00:00`. Rejected because users on the default midnight axis would be offered hours that do not exist on their grid column.
- **Alternative rejected:** Raising `day_start` beyond `06:00`. Rejected to stay compatible with `date-time-preferences` validation and `internal/digest`.

### D3. Logical day window in `Re-plan` and upstream ghost styling kept

- **Decision:** Replace `todayBlocks` with `logicalBlocks` in `web/src/lib/replan.ts`, returning open timed tasks in `[today >= axisStart]` and `[tomorrow < axisStart]` (shifted by `+ DAY_MINUTES`). When `endHour * 60 > DAY_MINUTES`, also load tomorrow's tasks and busy events as obstacles shifted past `24:00`. On Apply, `replanChanges` normalizes `minutes >= DAY_MINUTES` via `addDaysISO` so real calendar dates and `HH:MM` times are written through `dueFromView`. Post-midnight labels render with `(+1)` in `ReplanPreview.tsx`. Keep upstream's exact `replan?.ghosts` element classes and only map clock labels through `(g.start + axisStart) % DAY_MINUTES`.
- **Post-midnight `nowMinutes`:** Verified that `useNowMinutes.ts` already returns `minutes + 24 * 60` when `todayISO(d) !== logicalToday(...)`, so `DayColumn.tsx`, `SidebarSchedule.tsx`, and `replan.ts` already compare `now` on the same shifted timeline as post-midnight blocks.

### D4. Sidebar Schedule window

- **Decision:** When `axisStart > 0`, `SidebarSchedule.tsx` excludes current-day items whose end is `<= axisStart` and appends next-day items starting `< axisStart` shifted by `+ DAY_MINUTES`, showing `+1` beside their time. The `Now` line is no longer clamped to `23:59` before modulo formatting.

## Data model, offline, and convergence impact

- **Data model:** No new, renamed, or removed op fields or server tables. `GridPrefs.endHour` remains device-local (accepted range widened from `1..24` to `1..30`; out-of-range values still normalize safely).
- **Offline & convergence:** All transforms run locally on already-synced `user_prefs.day_start` (LWW) and device-local `GridPrefs`. Applying a Re-plan continues to emit standard field-level `due` ops with real calendar dates and wall times.
- **API & security:** No new routes, auth rules, environment variables, or outbound requests.

## Size and dependencies

- Zero new dependencies. No container image size change and negligible runtime memory impact (one small pure helper module `web/src/lib/dayAxis.ts`).

## Interface budget and design patterns

- Stays within `docs/interface-guide.md`:
  - At most 2 rows of chrome above the grid (unchanged).
  - At most 7 task properties visible by default (unchanged).
  - At most 6 primary sidebar destinations (unchanged).
  - At most 3 vertical scroll regions per screen (unchanged; sidebar Schedule remains non-scrolling at 5 rows max).
  - No new keyboard shortcuts (existing arrow, resize, and placement shortcuts keep working through `visualToWall`).
- Reuses existing screens (`Calendar`, `Settings › Calendar`, `SidebarSchedule`), so no new `screens.json` entry, `drag-alternatives.json` entry, or `web/src/proposals/` stories are needed. The PR includes before/after screenshots of the affected views.
