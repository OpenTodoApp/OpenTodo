# Tasks

Web tasks run `npm test` and `npm run build` in `web/`. Android compiles through CI (`ci.yml` dispatch).

## 1. Web app

- [x] 1.1 An optional zone for floating dates in `dueInstant`, `relativeFireAt`, `deadlineFireAt` and `sourceFireAt`. Verify: existing reminder tests pass.
- [x] 1.2 `followZoneChange(from, to)` and `followDeviceZone()` (the remembered zone in `meta`) in `reminders.ts`. Verify: `reminders.zone.test.ts` (floating moves, date-only and deadline at 09:00, zoned/absolute/snoozed stay, past and completed stay, first run only records).
- [x] 1.3 Called after a completed pull (`sync.ts`) and on zone change (`Shell.tsx`); `startShellPublishers` republishes on zone change. Verify: `npm test`, `npm run build`.

## 2. Android

- [x] 2.1 `BootReceiver` handles `TIMEZONE_CHANGED` with `HiddenRun.enqueueRefresh`, listed in the manifest. Verify: CI Android build.

## 3. Docs and checks

- [x] 3.1 `docs/reminders.md`: the time follows you. Verify: `make docs-check`.
- [x] 3.2 `changelog.d/Fixed/reminders-follow-zone.md`. Verify: `make repo-check`.
- [ ] 3.3 Device run: change the phone's zone and see a floating reminder move. Left open: needs a phone.
