## 1. Web app

- [x] 1.1 `appBadge.ts`: `shellBadge` (the counts of the next 7 days for the Count, none for Off), `badgeMode`, `onBadgeModeChange`; verified by `shellBadge.test.tsx`
- [x] 1.2 `shell.ts`: the `badge` capability and `ShellWidgetData.badge`; sign-out sends no counts to a shell with `badge`; verified by `shellBadge.test.tsx`
- [x] 1.3 `shellPublish.ts`: `publishToday` adds `badge` for a shell that lists it, from the current workspace's visible open tasks; a change of Count republishes; verified by `shellBadge.test.tsx`
- [x] 1.4 `AppBadge.tsx`: the card shows in a shell that lists `badge`, its notice while the device's notifications are off; verified by `shellBadge.test.tsx`
- [x] 1.5 Shared fixtures `widget-badge.json` and `widget-badge-off.json`; verified by `shellBridge.fixture.test.ts`

## 2. iPhone app

- [x] 2.1 `WidgetPublication`: `Badge` read leniently, `Publication.badge`, `badgeCount(now:calendar:)`; verified by `WidgetPublicationTests` (fixtures, leniency, decision)
- [x] 2.2 `Reminders.showBadge`, called on every publication (`BridgeHost`), on becoming active (`AppDelegate`), after notifications are allowed, and on Change server (`AppModel`); verified by the iOS CI job
- [x] 2.3 `Bridge.capabilities` lists `badge` in both runs; verified by `BridgeTests`

## 3. Docs and checks

- [x] 3.1 `docs/app-icon-badge.md` and `docs/ios-app.md`; `make docs` and `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Added/ios-app-icon-badge.md`
- [x] 3.3 vitest on the touched areas, typecheck, eslint, `make openspec-validate`, `make repo-check`
