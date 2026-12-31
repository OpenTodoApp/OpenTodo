## ADDED Requirements

### Requirement: Sidebar Schedule follows My day starts at
When `user_prefs.day_start` is greater than `00:00`, the sidebar **Schedule** SHALL show the current logical day's remaining timed tasks and events, omitting items from today that ended at or before `day_start` and including items from the next calendar day starting before `day_start` (not yet ended by the current time) in chronological order after midnight with a `+1` mark beside their time. When `day_start` is `00:00`, behaviour SHALL be unchanged. The section stays read-only, non-scrolling (at most five items), and works offline from local tasks and cached events.

#### Scenario: Late-night task appears in Schedule with +1
- **WHEN** `day_start` is `05:00`, it is `22:17` on `2026-12-20`, a task is due `2026-12-20 22:15` (1h 45m), and another task is due `2026-12-21 01:30`
- **THEN** the sidebar **Schedule** lists `22:15` first and `01:30 +1` after it

#### Scenario: Finished early-morning item omitted after midnight
- **WHEN** `day_start` is `05:00`, it is `01:30` on `2026-12-21`, and a task was scheduled `2026-12-21 00:30` for 30 minutes
- **THEN** the sidebar **Schedule** omits the finished `00:30` task

#### Scenario: Default midnight setting is unchanged
- **WHEN** `day_start` is `00:00`
- **THEN** the sidebar **Schedule** lists only today's remaining timed tasks and events with no `+1` mark
