## ADDED Requirements

### Requirement: Day axis follows My day starts at
When `user_prefs.day_start` is greater than `00:00` (`date-time-preferences`), the Day and Week calendar grids SHALL start each day column at `day_start` and end at `day_start` of the next calendar day. Hour labels for `00:00` and later on the next calendar day SHALL carry a `+1` mark. Timed tasks, additional task time blocks, events, slots, and projections starting before `day_start` on the following calendar day SHALL be drawn in the lower portion of the logical day's column, and items ending at or before `day_start` SHALL stay in the previous logical day's column only. Items straddling `day_start` SHALL keep the owning calendar date of each rendered column segment. A task block starting before midnight whose length runs past `24:00` SHALL extend past midnight up to `day_start (+1)` instead of being clipped at `23:59`, and task blocks / drag ghosts whose estimated end runs past `24:00` SHALL label that true end time with `(+1)`. Frame bands crossing `day_start` SHALL draw only the portion falling inside that logical day. Dragging, resizing, dropping, and drag ghosts SHALL map visual rows back to the item's real calendar date and `HH:MM` wall time without shifting stored values. The rotation is a read-time transform: it SHALL work offline, write nothing extra to the op log, and converge identically once devices sync `user_prefs.day_start`.

#### Scenario: Night-owl column shows one unbroken day
- **WHEN** `day_start` is `05:00`, a task is due on 2026-12-20 at `22:15` with a `105`-minute estimate, and another task is due on 2026-12-21 at `01:30`
- **THEN** the `2026-12-20` column starts at `05:00`, labels `00:00` through `04:00` with `+1`, draws the `22:15` block extending to `00:00`, and draws the `01:30` task in the `2026-12-20` column under `01:00 +1`

#### Scenario: Stored dates and times stay unchanged on drag
- **WHEN** `day_start` is `05:00` and the user drags a task onto the `01:30 +1` slot of the `2026-12-20` column
- **THEN** the task is stored with due date `2026-12-21` and due time `01:30`, both online and offline

### Requirement: Grid ends past midnight
When `user_prefs.day_start` is greater than `00:00`, the per-device **Grid ends** preference in Settings › Calendar SHALL allow whole hours past `24:00` up to `24 + floor(day_start / 60)` (at most `30`, i.e., `06:00 (+1)`), labelling hours after `24:00` as `HH:00 (+1)`. While `day_start` is `00:00`, the selector SHALL stop at `24:00`. Stored values above `24` SHALL remain valid up to `30` in `normalizeGridPrefs` and SHALL remain device-local (never synced, working offline). Server-facing assistant working-day requests and free-time reads SHALL clamp `endHour` to `24`.

#### Scenario: Extend Grid ends for a 05:00 day start
- **WHEN** `day_start` is `05:00` and the user opens Settings › Calendar
- **THEN** **Grid ends** offers hours through `05:00 (+1)` (`29`) and saves the chosen value on this device only

#### Scenario: Assistant requests clamp night-owl endHour
- **WHEN** `GridPrefs.endHour` is `27` and an assistant skill reads `workday()`
- **THEN** the returned `workday.endHour` is clamped to `24`

### Requirement: Re-plan uses the logical day
Re-plan SHALL treat the logical day's open timed tasks as `[today >= day_start]` plus `[tomorrow < day_start]` shifted past `24:00` (`DAY_MINUTES + minutes`). Tasks on the previous calendar day before `day_start` SHALL belong to yesterday's logical day and SHALL NOT be treated as missed blocks of today. When **Grid ends** extends past `24:00`, Re-plan SHALL pack missed blocks through that post-midnight horizon, treat tomorrow's early-morning tasks and busy events inside the horizon as obstacles, label post-midnight times with `(+1)` in the preview, and render post-midnight ghost blocks on the corresponding visual row without changing upstream ghost styling. Applying a move to a time at or past `24:00` SHALL write the next calendar date and modulo wall `HH:MM` through the ordinary op log, working offline and converging by last-writer-wins.

#### Scenario: Yesterday's tasks are all excluded from today's Re-plan
- **WHEN** `day_start` is `05:00`, today is `2026-12-21` at `08:45`, and yesterday has incomplete timed tasks at `2026-12-20 21:00`, `2026-12-20 22:30`, and `2026-12-21 01:30`
- **THEN** none of those three tasks is offered as a missed block for Re-plan today

#### Scenario: Post-midnight packing and Apply
- **WHEN** `day_start` is `05:00`, **Grid ends** is `03:00 (+1)`, a missed block from `2026-12-20` is placed at `01:30 (+1)`, and the user chooses Apply
- **THEN** the preview labels the target time `01:30 (+1)` and Apply writes due date `2026-12-21` and due time `01:30` as one undoable op batch
