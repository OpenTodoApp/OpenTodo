# Design: Rotated calendar day axis

- **Read-time transform only:** Stored `due.date` / `due.time` values in IndexedDB and the op log are never shifted. `rotateCalendarDays` keeps real wall-clock metadata in every day map (`blocks`, `timeBlocks`, `blockPlace`, `events`, `slots`, `projected`) and writes visual row coordinates `[0, 1440)` only into `layout.blocks`.
- **Visual date ownership:** `itemDateForVisual(colDate, visualStart, axisStart)` shifts to `colDate + 1` only when the rendered block starts in the `+1` section (`visualStart >= 1440 - axisStart`). A block straddling `day_start` (e.g., `04:00–07:00` with `day_start = 05:00`) keeps the right date in both columns.
- **Multi-block tasks (`task-time-blocks`):** `timeBlocks` and `blockPlace` rotate alongside `blocks` so additional blocks scheduled before `day_start` on the next date draw in the previous logical column.
- **Per-device `endHour` vs. 24-hour APIs:** `GridPrefs.endHour` allows integers `1..30` locally. Server-facing assistant `workday()` and free-time reads clamp `endHour` to `Math.min(prefs.endHour, 24)` to match `internal/assistant/loop.go`.
- **Honest end labels past midnight:** Task blocks and drag ghosts compute `rawEnd = block.start + length` when estimated and display `HH:MM (+1)` for `rawEnd > 1440`.
- **Sidebar Schedule after midnight:** Because `useNowMinutes()` returns logical minutes (`> 1440`) before `day_start`, next-day early-morning items are filtered against `Math.max(0, now - DAY_MINUTES)`.
- **Offline and sync:** Zero schema or op-log changes; devices converge identically once `user_prefs.day_start` syncs.
