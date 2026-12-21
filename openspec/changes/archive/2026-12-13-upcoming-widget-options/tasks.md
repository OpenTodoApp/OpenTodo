## 1. Web app

- [x] 1.1 `shellUpcoming` takes Upcoming's options: Start with Today (Today's tasks under today in Today's order), each day's order through `upcomingDayOrder` (exported from `listGroups`, which uses it too), tasks of others, and projected dates marked `projected` after each day's tasks, outside `count`. Verified: `npx vitest run src/lib/shellPublish.test.ts` ("the Upcoming widget follows Upcoming's options").
- [x] 1.2 `publishToday` reads the options from the preferences row and this device's Show repeating occurrences (`lib/projectionSwitches.ts`), and republishes when the switch changes. Verified: `npx vitest run src/lib/shellPublish.test.ts src/app/upcomingProjections.test.tsx src/app/calendarProjections.test.tsx`.
- [x] 1.3 Bridge contract: `ShellWidgetUpcomingRow.projected` (`make bridge-contract`), the fixture `widget-upcoming-options.json` and `projected` in the Upcoming rows of the widget fixtures. Verified: `UPDATE_BRIDGE_FIXTURES=1 npx vitest run src/lib/shellBridge.fixture.test.ts`, `make repo-check`.

## 2. Android widget

- [x] 2.1 `WidgetModel` reads `projected`, counts "+ n more" from tasks only and never ticks a projected row; the widget draws it without a circle and today's heading as "Today". Verified: `WidgetModelTest.projectedDatesAreOutsideTheCount`, `WidgetModelTest.upcomingDayHeadings`, `BridgeFixtureTest.upcomingOptionsWidget` in CI's Android job.
- [x] 2.2 `mobile/AUDIT.md` records that the check on a real Android phone (both options on and off, a projected date tapped, an older app's tick) was not run: no device.

## 3. Docs, release

- [x] 3.1 `docs/android-app.md` Widgets says the Upcoming widget follows Upcoming's options. Verified: `make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Fixed/upcoming-widget-options.md`. Verified: `make repo-check`.
