# Design

## Context

`day-boundary` gave one `logicalToday()` and a synced `day_start` (whole hours `00:00` to `06:00` in Settings; a newer client may write minutes). The calendar's grid is a separate per-device preference (`startHour` 0 to 23, `endHour` 1 to 24) and each column is one calendar date from 00:00 to 24:00.

## Decisions

**D1. A logical day column is a calendar date's `day_start` to the next date's `day_start`.** A task with date `d` and time `h` belongs to column `d` when `h >= day_start`, else to column `d - 1`, drawn at `h + 24:00` minutes. A task with no time is unaffected and stays in its date's column's all-day lane. Zoned times are converted to the viewer's zone first, as today. Pure function in `calendar.ts`, tested against the cases of the issue. Alternative rejected: shifting stored dates, which breaks convergence and every other reader of `due`.

**D2. The grid end is stored as hours from the column's start date's midnight, 1 to `24 + day_start`.** `22` keeps meaning 22:00; `27` means 03:00 the next morning. This is additive and per device, so no migration: a device on an older build reads a value above 24 as invalid and falls back to the default, which is the existing rule for invalid values. Alternative rejected: a second "ends next day" flag, which adds a state the two hour lists already express.

**D3. Grid start ranges from `day_start` to 23.** Hours before the day start are the previous column's tail, so offering them would draw the same time twice. When the day start later rises above a stored grid start or falls below a stored grid end, the stored value is kept and the grid draws clamped values, as the settings do for an out-of-range value today.

**D4. Axis and labels.** The hour axis labels read the clock time (`1 AM`) after midnight, with no new chrome; the Grid ends option reads `03:00 +1`. The sidebar Schedule and Today's agenda put `+1` after a time past midnight, the label the issue asked for.

**D5. Re-plan** takes `now` as minutes into the logical day (clock minutes plus 24:00 between midnight and the day start), packs up to `endHour * 60` and treats existing blocks and busy events through the same `logicalSlot`, so a meeting at 00:30 blocks the late slot. "After the grid end" stays as specified.

**D6. Other readers keep a 24:00 limit.** The assistant and agent tools take `day_end_hour` of at most 24; they read a grid end past 24:00 as 24:00 and never fail on it.

## Data model impact

None on the op log or the schema. `GridPrefs.endHour` accepts 1 to 48 on the device; nothing is renamed.

## Interface budget (`docs/interface-guide.md`)

No new row of chrome, property, destination, scroll region or shortcut: two existing selects get longer lists, rows get a `+1`. No new screen or pattern, so no workbench proposal.

## Size and memory

No dependency; about +0.4 KB gzipped. No server change.

## Risks

Daylight-saving days make a column 23 or 25 hours; the grid keeps drawing 24 hours as today and places by wall-clock time. Multi-day blocks crossing the day start are split per column like those crossing midnight today.
