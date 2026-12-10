# Tasks

Groups 1 and 2 are Go and run in that order; groups 3 and 4 are web and run in that order; the two chains are independent against the contract in design D3. Group 5 comes last.

Verify backend tasks with `go test ./internal/... -count=1` and frontend tasks with `TZ=UTC npx vitest run <area>`, `npx tsc -p tsconfig.json --noEmit` and `npm run build` in `web/`.

## 1. Server: writer and worker (design D2, D4, D7)

Touches: `internal/calsync/{events.go,event_dav.go,event_graph.go,event_create.go,event_create_test.go}`, `internal/calsync/calsynctest/server.go`, `internal/calsync/graphtest/server.go`.

- [ ] 1.1 Add `NewEvent` and `EventWriter.Create` to `events.go`, and a `uid` check (lower-case UUID). Verify with `go build ./...`.
- [ ] 1.2 `davEvents.Create`: build the VCALENDAR of D4 (timed with `TZID` and `VTIMEZONE`, all-day with dates), `PUT` once with `If-None-Match: *` through `DoOnce`, adopt on `412` with the same UID and no task mark, `event_changed` on another UID, `event_gone` on Google's `409`, re-read a missing ETag. Verify with `event_create_test.go` against `calsynctest`: timed, all-day, CR/LF in the summary, 412 adopt (one object), 412 other UID, 409, 403, 405, a 3xx is one request.
- [ ] 1.3 `graphEvents.Create`: `POST` with `subject`, `start`, `end`, `isAllDay`, `showAs`, `transactionId` `opentodo-<conn>-ev-<uid>`, no attendees. Extend `graphtest` to honour `transactionId`. Verify: one event after two posts, 403, a zone without a Windows id is written in UTC.
- [ ] 1.4 `Worker.CreateEvent` in `event_create.go` (lock, shown-calendar check, `EditEvents`, `caps.create`, write, `occurrenceOf`, `ReplaceManagedEvent`, notify, decorate); a 403 changes no caps. Verify: the row is cached and served by the events route, one notify, each refusal writes nothing, a following sync cycle leaves the event alone in the target calendar.

## 2. Server: route (design D3)

Touches: `internal/httpapi/{calsync_events.go,calsync_events_test.go,policy_test.go}`, `internal/audit/events.go`.

- [ ] 2.1 Register `POST /api/v1/calendar-sync/connections/{id}/events` with `signedIn.DemoDenied()` behind `gate`, no `.Reach()`; body validation (4 KB, unknown members, `uid`, `summary`, `start`/`end` with `tz` when timed, `calendarUrl`); the shared `calsync.event` limiter; 201 and 200. Verify with `calsync_events_test.go`: every error row of D3, a workspace-limited token, a read and an agent token, the demo, the limiter.
- [ ] 2.2 Audit action `created` under `event_action`. Verify with `go test ./internal/audit ./internal/httpapi ./internal/codesize`.

## 3. Web: data layer (design D5, D6)

Touches: `web/src/lib/{types.ts,api.ts,calendarEventEdits.ts,calendarFeeds.ts}` and their tests.

- [ ] 3.1 `NewCalendarEvent`, `EventCommand.create`, `api.createCalendarEvent`. Verify with an `api` test of the URL and body.
- [ ] 3.2 `createEvent(sub, input)`: pending row and command in one transaction; merge an edit, cancel on delete before send, `next` while sending; flush swaps the pending row for the answer; refusal removes it; online failure keeps Retry and Discard. Verify with `calendarEventEdits.test.ts` (fake-indexeddb): offline then online, swap, refusal, merge, cancel, Undo before and after send.
- [ ] 3.3 `refreshEvents` keeps pending creates and drops one whose UID arrived; never re-adds a `sending` create. Verify with `calendarFeeds.test.ts`.

## 4. Web: menu and dialog (design D8)

Touches: `web/src/app/calendar/{addHere.tsx,NewEventDialog.tsx}`, their tests, the message catalogs, `scripts/ux-audit/screens.json`.

- [ ] 4.1 "New event here…" in `AddHereItems`, shown only with a calendar of D1; opens the lazy `NewEventDialog`. Verify with a component test: hidden without, shown with, on the grid and in Month.
- [ ] 4.2 `NewEventDialog`: title, calendar select (D1, last used by default, `localStorage` in try/catch), date, start, end, all-day; Create calls `createEvent` once and shows the toast with Undo. Verify with a component test of the defaults and the call; strings in every catalog (`node scripts/i18n-check.mjs`).
- [ ] 4.3 Add the dialog to `scripts/ux-audit/screens.json`. Verify with `make ux-audit` and `npm run build` with the bundle budget unchanged (report the gzip delta).

## 5. Docs and release

- [ ] 5.1 `docs/calendar-sync.md` and `docs/calendar-views.md` (creating an event, which calendars), `docs/api.md` (the route and its errors); `make docs-check`.
- [ ] 5.2 `changelog.d/Added/calendar-event-create.md`.
- [ ] 5.3 Run `make check`.
