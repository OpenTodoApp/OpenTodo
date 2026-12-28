## Why

On Android's native Today (#3891), a day with no open tasks but habits still to keep
said "Nothing due today." above the Habits card. The habits are due today; the empty
line was false and hid that the card was the day's remaining work.

## What Changes

- The native Today view leaves out its "Nothing due today." empty line while habits
  are still to keep. Once every habit is kept (or none is due), the line returns.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `phone-ui`: "A quieter Today and Upcoming on a phone" gains the habits case.

## Impact

- Web only: `web/src/app/surfaces/todayView.ts` and its test. No new strings, no op,
  no server change, no dependency. The other points of #3891 (the Done today tile
  beside its group, the briefing line) are design choices left to the maintainer.
