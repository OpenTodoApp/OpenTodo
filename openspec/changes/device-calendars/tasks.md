# Tasks

## 1. Server: device subscriptions

- [x] 1.1 Migration `0084_device_calendars.sql`: the side table `calendar_device_sources` with a unique `(user_id, device_id, device_calendar_id)` (D1). Verify `go test ./internal/store/...` with a migration test that an existing subscription reads back unchanged. (Done: `TestMigrationDeviceCalendars`, which also checks the re-run and the cascade.)
- [x] 1.2 `internal/calfeed`: the `Subscription` fields `Source`, `DeviceID`, `DeviceName`, `DeviceCalendarID`, `BusyOnly` and `UploadHash`. Creating a device subscription counts toward `MaxSubscriptions` and returns the existing one for the same device and calendar. The worker selects URL subscriptions only. Verify `go test ./internal/calfeed/...` with tests for the limit, the duplicate and a worker run that makes no request for a device row. (Done: `TestCreateDevice`, `TestWorkerSkipsDeviceSubscriptions`.)
- [x] 1.3 `calfeed.Store.ReplaceWindow`: one transaction that replaces the subscription's occurrences and sets `last_success_at`, `upload_hash`, `event_count`, warnings and the cleared stop reason. Equal hash is a no-op. Verify `go test ./internal/calfeed -run 'ReplaceWindow|BusyOnly|UploadValidate'`, covering replace, no-op, the wrong device, a disabled subscription and every validation error. (Done.)

## 2. Server: routes

- [x] 2.1 `POST /api/v1/calendar-feeds/subscriptions` accepts `device` as an alternative to `url`: both or neither give 400, a missing `calendarId` or a name over 100 characters gives 400, and a read or agent token gives 403. The response and `GET` report `source`, `deviceName`, `busyOnly` and `uploadHash`. Verify `go test ./internal/httpapi -run CalendarFeeds` with the scenarios of "Adding calendars from a device" and the modified "Subscription fields".
- [x] 2.2 `PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences` through `routes.handle` with the signed-in write policy and `.demoDenied()`, behind `feedsGate`. It checks the window (130 days at most), the count (5,000), the 2 MiB body, the matching device id (409), the source (409), another user's id (404) and busy-only content (400 naming `summary` or `location`). It then calls `ReplaceWindow` and sends the live change signal. Verify `go test ./internal/httpapi -run DeviceCalendar`, covering every scenario of "Uploading a device calendar's occurrences", including 401 without credentials and 403 for a read token.
- [x] 2.3 `GET /api/v1/calendar-feeds/events` serves device occurrences without `rev` and `access`, and the subscription with `source`, `deviceName` and `busyOnly`. A busy-only occurrence has no summary. A stopped device subscription's events are still served. Verify `go test ./internal/httpapi -run CalendarEvents`.
- [x] 2.4 `PATCH` accepts `busyOnly` and, from the owning device, `stoppedReason` of `device_access` or `device_calendar_gone`, or clearing it. Other values give 400. Verify `go test ./internal/httpapi -run CalendarFeeds`.
- [x] 2.5 The new route in the API docs (`docs/api.md`, `docs/openapi.json`) and the v1 surface; `demo.go` already denies the whole `/api/v1/calendar-feeds` prefix. Verify `go test ./internal/httpapi`. (Done: the route answers `200 {subscription, changed}` rather than `204`, so it has a response example.)

## 3. Bridge contract

- [ ] 3.1 `mobile/contract/schema/calendars.json` (`x-since: 2`): the capability `device-calendars`, the method `readDeviceCalendars` and its arguments, the events `device-calendars` (access, calendars, occurrences, with `maxItems` 200 and 10,000) and `device-calendars-changed`. `VERSION` goes to 2. Verify `make bridge-contract` and `make repo-check` (the additive rule).
- [ ] 3.2 Fixtures in `web/src/lib/shellBridge.fixture.test.ts` for a read with full access, one with `writeOnly`, and an unknown access value read as not full. Verify `npm test` in `web/` and the iOS `OpenTodoTests` decoding the fixtures.

## 4. iOS shell

- [ ] 4.1 `DeviceCalendars.swift`. It holds the access status and the request: `requestFullAccessToEvents` on iOS 17+, `requestAccess(to: .event)` on 16.4. It asks only when `requestAccess` is set and the status is not determined, and never in a background run or for another origin. It reads calendars grouped by `source` and occurrences for the asked ids and range, mapping `uid`, `instance`, `tz`, `allDay` and `free` (D5). The mapping is a pure function. Verify `OpenTodoTests` with an in-memory `EKEventStore` fake, covering a weekly event with a moved occurrence, a floating event and an all-day event.
- [ ] 4.2 The bridge: list `device-calendars` in `capabilities`, answer `readDeviceCalendars` with the `device-calendars` event, and send `device-calendars-changed` on `EKEventStoreChanged` debounced to 5 seconds while the page is loaded. Verify `OpenTodoTests` for the debounce and the refusal for another origin.
- [ ] 4.3 `project.yml`: `NSCalendarsFullAccessUsageDescription` and `NSCalendarsUsageDescription` ("OpenTodo shows the calendars you choose on your other devices, through your server."), translated in `InfoPlist.xcstrings`. `PrivacyInfo.xcprivacy` declares calendar data for app functionality. Verify by building with `make` for the iOS target, and that `plutil -lint` passes on the generated Info.plist.

## 5. Web app

- [ ] 5.1 `web/src/lib/deviceCalendars.ts`: `syncDeviceCalendars()` reads this device's enabled device subscriptions (by `getDeviceId()`) with one `readDeviceCalendars`, drops the summary and location for busy only, hashes canonically (D3), uploads each changed one, and applies D7's stop and clear by `PATCH`. It is called on start and `visible` after 5 minutes, on `device-calendars-changed`, and in the background run before `backgroundDone`. Verify `npm test` with tests for the hash being stable under reordering, busy only removing the details, no request when the hash is equal, a stopped reason on `denied` and on a missing calendar, and the background run waiting for the upload.
- [ ] 5.2 Settings → Calendars: the "Add calendars from this iPhone" action (only with the capability and calendar feeds on), the dialog (calendars by account, checkbox, Busy only, the encrypted-account default and notice, the refused-access explanation with "Open iPhone Settings", disabled offline), and device rows with device name, last upload and stop reasons. Follow the `ui` skill. Verify `npm test`, `npm run build`, and `make shots` at 1280 and 390 px in light and dark, with before and after in the pull request.
- [ ] 5.3 Calendar views: draw a busy-only event as "Busy" (translated in every locale), and show "Calendars as of <time> · <device>" when an enabled device subscription with events in view is over 12 hours old (D8). Verify `npm test` for both scenarios of "Stale device calendars are visible", and that `make bundle-budget` is unchanged.
- [ ] 5.4 Translations for every new string in `web/src/locales`. Verify `npm test` (the locale completeness test).

## 6. Docs and release

- [ ] 6.1 `docs/calendar-feeds.md`: a "Calendars from your iPhone" section on what is uploaded, busy only, staleness and the limits. Also `mobile/README.md` (the bridge family) and the in-app help. Verify `make docs` and `make docs-check`.
- [ ] 6.2 Changelog fragment `changelog.d/Added/device-calendars.md`. Verify `make repo-check`.
- [ ] 6.3 Device check on a real iPhone through TestFlight: add an Exchange or Google work calendar as busy only, move a meeting in Calendar and see it on the laptop within a minute, turn off access and see the stop reason, and leave the phone off for 12 hours and see the staleness note. Record the result in the pull request.
- [ ] 6.4 `make check`.
