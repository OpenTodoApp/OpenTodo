## Why

Plan shows each day's planned time against the day length with a capacity bar. Week, where the same days are time-blocked, names the day only, so checking whether a day is full means switching views.

## What Changes

- A device preference "Day totals in Week" in Settings › Calendar, off by default.
- When on, each Week day head (grid and phone agenda) shows the Plan's figure (`3h 15m / 10h`) and capacity bar, from the same sources as Plan.
- When off, Week is unchanged.

## Capabilities

### Modified Capabilities

- `time-blocking`: "Overlap and capacity" allows figures and a bar in the Week's day heads when the preference is on.

## Impact

Web only. One new field in the device's grid preferences (not synced, no op or API change). No new dependency.
