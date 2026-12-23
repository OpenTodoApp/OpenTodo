# Proposal

## Why

Completing or skipping a late occurrence of a repeating task through the REST API counted "today" by the server's clock (#3501). In the evening at UTC−5, a Docker server in UTC is already on tomorrow, so a series one day late jumped a day too far. The server already keeps the zone the user's devices report, for reminders and the digest.

## What Changes

- "Today" for a series written by the server on a user's behalf (occurrence complete, skip and edit, the occurrence list, a split, a completion over REST, CalDAV, a public task page or the assistant tools) is the user's logical today in their reported zone, with their day start, as the app counts it.
- Without a reported zone (no device synced yet) the server's local date stays, so a server run with `TZ` keeps its answer.

No op field, route, setting, env var or dependency.

Roadmap: none; fixes GitHub issue #3501.

## Capabilities

### Modified Capabilities

- `recurring-tasks`: Occurrences through the API and CLI count today in the user's zone.

## Impact

- `internal/httpapi` (`seriesToday` in away.go and its callers), `internal/httpapi/davroutes`, `internal/agenttools` (`Options.UserToday`), `occurrence_actions_test.go`.
