## 1. Specs

- [x] 1.1 Deltas for `caldav-sync` "Writes become operations" and "Alarms as reminders". Verified by `openspec validate --all --strict`.

## 2. Server

- [x] 2.1 `alarmWrites` matches an alarm without a served UID to an equal unclaimed reminder. Absolute alarms take a reminder in their minute, else the closest; a UID already taken in the write falls back the same way. Verified by `go test ./internal/httpapi -run 'TestCaldavClientsDoNotPingPong|TestCaldavReserialisedChangesStillWrite|TestCaldavAbsoluteAlarmsWithoutUIDsKeepTheirReminders|TestCaldavDuplicateAlarmUIDTakesTheEqualReminder|TestThunderbirdDatesAndAlarms'`.
- [x] 2.2 `caldav.SameExtra` compares `ical_extra` as a set of properties and components, without the UIDs of kept alarms, used by `update`. Verified by `go test ./internal/caldav -run TestSameExtra` and `TestCaldavClientsDoNotPingPong` (two apps, ten writes, no op, CTag and ETag unchanged).

## 3. Check

- [x] 3.1 `docs/caldav.md` says an unnamed alarm equal to a reminder and reordered client data change nothing; changelog fragment `changelog.d/Fixed/caldav-idempotent-put.md`. Verified by `make docs-check` in CI.
- [x] 3.2 `go vet`, `gofmt`, `make modernize`, `go test ./internal/caldav/... ./internal/httpapi/... ./internal/sync/...`, `openspec validate --all --strict`.
