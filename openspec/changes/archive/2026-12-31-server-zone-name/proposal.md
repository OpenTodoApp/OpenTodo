## Why

The server knows a person's time zone only as the offset their devices last reported (GitHub issue #3706, point 4). A date in another season gets today's offset: a reminder the server works out for a task due in July, written in January from the API, a calendar client or an assistant, is an hour off in a zone with summer time. Routines also keep the old offset after the clocks change until a device syncs.

## What Changes

- The app sends its named zone (`tz`, such as `Europe/Rome`) with the offset on every sync.
- The server keeps the name while it agrees with the offset sent with it. It then works out dates in that zone, each in its own season: REST, CalDAV and assistant reminders, logical today, digests and routines.
- An older app that sends only an offset keeps the name while the offset agrees, and drops it when the device is somewhere else; the offset rules then, as before.

## Capabilities

### New Capabilities

### Modified Capabilities

- `reminders`: the server's zone for a person is their named zone when a device reported one.

## Impact

- `internal/httpapi` (sync request field `tz`, zone lookup), `internal/rules` (routine offset), `web/src/lib/sync.ts` and `api.ts`.
- Additive: the field is optional; servers ignore it before this change and older apps keep working.
- No new data beyond one setting per person (`tz_name:<uid>`), the same kind of fact as the stored offset.
