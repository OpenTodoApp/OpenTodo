# Tasks

## 1. Published data

- [x] 1.1 Each Today, Upcoming and Inbox row publishes its deadline and its subtasks done of all, when set, and nothing while locked; `deadlineDates` when the account shows deadlines as dates. Verified: `web/src/lib/shellPublish.test.ts` (`npx vitest run`).
- [x] 1.2 The shared bridge fixtures carry the details. Verified: `web/src/lib/shellBridge.fixture.test.ts`.
- [x] 1.3 The native priority colours are the app's tokens. Verified: `web/src/ui/tokens/nativeWidgets.test.ts`.

## 2. Android widgets

- [x] 2.1 Today, Upcoming and Inbox rows: the priority circle, one-line title, the muted details line with the deadline countdown and the subtasks, 40 dp rows, the accessible name in words, a redraw at the next day. Verified: `./gradlew --offline :app:testDebugUnitTest` (`WidgetModelTest`, `BridgeFixtureTest`, `WidgetColorTest`), `:app:lintDebug`, `:app:assembleDebug`.
- [ ] 2.2 A check on a real Android phone, light and dark, with TalkBack (after the merge; a cloud session has none).

## 3. iOS widgets

- [x] 3.1 Today and Inbox rows: the priority circle, the deadline and subtasks on the row's line, closer rows, the accessible name in words, a timeline entry at the next day. Verified: `make ios` in CI (`ShellDataTests`).
- [ ] 3.2 A check on a real iPhone, light and dark, with VoiceOver (after the merge).

## 4. Docs, release

- [x] 4.1 Docs: the Android and iPhone apps' Widgets sections say what a row shows. Verified: `make docs-check`.
- [x] 4.2 Changelog fragment `changelog.d/Changed/widget-rows-like-app.md`. Verified: `make repo-check`.
