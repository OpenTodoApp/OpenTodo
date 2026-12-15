## 1. Server

- [x] 1.1 The events route's connected-calendar entries carry `syncState`, `connectionName` and `syncedAt`; a refused password makes `syncState` `reconnect` (`go test ./internal/httpapi -run TestCalendarEventsCarryConnectionHealth`)

## 2. Views

- [x] 2.1 `syncTrouble` and `syncTroubleText`: the first troubled connection, the time today, the date before, never synced (vitest `src/app/calendar/calendarStatus.test.ts`)
- [x] 2.2 Day shows "Fastmail hasn’t synced since 09:05" linking to Settings, and nothing once it syncs (vitest `src/app/calendarView.test.tsx`)
- [x] 2.3 A link to the calendar sync card opens the Calendars page on Sync (vitest `src/app/calendarSyncSettings.test.tsx`)

## 3. Check

- [x] 3.1 `npm test` and `npm run build` in web/, `make bundle-budget`, `make openspec-validate`, `make docs-check`, `make i18n-check`
