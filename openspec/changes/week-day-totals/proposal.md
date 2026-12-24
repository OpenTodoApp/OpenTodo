## Why

Week, where days are time-blocked, names the day only, so checking how full a day is means switching to Day or Plan.

## What Changes

- Each Week day head (grid and phone agenda) shows the Day view's capacity line (`7h 15m / 10h`) beside the day name.
- The grid hides it where the column is too narrow. A day with nothing planned shows no figure.
- Same source as the Day view, so meetings count only when "Count meetings in capacity" is on.

## Capabilities

### Modified Capabilities

- `time-blocking`: "Overlap and capacity" shows the hours in the Week's day heads.

## Impact

Web only. No new setting, string, op, API change or dependency.
